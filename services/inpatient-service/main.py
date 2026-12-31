from __future__ import annotations

import os
from datetime import datetime
from typing import List, Optional

import httpx
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text, create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import Session, joinedload, relationship, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "mysql+pymysql://root:root@db:3306/florion_inpatient")
LARAVEL_API_URL = os.getenv("LARAVEL_API_URL", "http://host.docker.internal:8000/api")
INTERNAL_SERVICE_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "")

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# ==================== SQLAlchemy Models ====================

class Cage(Base):
    __tablename__ = "cages"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    cage_type = Column(String(50), default="Standard")
    daily_rate = Column(Integer, nullable=False, default=150000)
    status = Column(String(20), default="available")

    hospitalizations = relationship("Hospitalization", back_populates="cage")


class Hospitalization(Base):
    __tablename__ = "hospitalizations"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, nullable=False, index=True)
    owner_id = Column(Integer, nullable=True, index=True)
    cage_id = Column(Integer, ForeignKey("cages.id"), nullable=False)
    admission_date = Column(DateTime, default=datetime.utcnow)
    discharge_date = Column(DateTime, nullable=True)
    diagnosis = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(20), default="admitted")
    total_days = Column(Integer, default=1)
    total_cost = Column(Integer, default=0)

    cage = relationship("Cage", back_populates="hospitalizations")
    monitorings = relationship("Monitoring", back_populates="hospitalization", cascade="all, delete-orphan")


class Monitoring(Base):
    __tablename__ = "hospitalization_monitorings"

    id = Column(Integer, primary_key=True, index=True)
    hospitalization_id = Column(Integer, ForeignKey("hospitalizations.id"), nullable=False)
    recorded_at = Column(DateTime, default=datetime.utcnow)
    temperature = Column(String(20), nullable=True)
    medication_given = Column(Text, nullable=True)
    feeding_notes = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)
    recorded_by = Column(String(100), nullable=True)

    hospitalization = relationship("Hospitalization", back_populates="monitorings")


Base.metadata.create_all(bind=engine)


def seed_default_cages():
    db = SessionLocal()
    try:
        if db.query(Cage).count() == 0:
            db.add_all([
                Cage(code="KDG-01", cage_type="Standard", daily_rate=35000, status="available"),
                Cage(code="KDG-02", cage_type="Standard", daily_rate=35000, status="available"),
                Cage(code="ICU-01", cage_type="ICU", daily_rate=50000, status="available"),
            ])
            db.commit()
    finally:
        db.close()


seed_default_cages()

# ==================== Helper Integrasi Auto-Queue Kasir & Notifikasi WA ====================

def push_inpatient_to_cashier(h: Hospitalization, days: int, total_cost: int) -> bool:
    headers = {"Accept": "application/json", "Content-Type": "application/json"}
    if INTERNAL_SERVICE_TOKEN:
        headers["X-Internal-Token"] = INTERNAL_SERVICE_TOKEN
        headers["Authorization"] = f"Bearer {INTERNAL_SERVICE_TOKEN}"

    cage_label = f"{h.cage.code} ({h.cage.cage_type})" if h.cage else f"Kandang #{h.cage_id}"
    daily_rate = h.cage.daily_rate if h.cage else (total_cost // max(days, 1))

    payload = {
        "source": "inpatient",
        "reference_id": h.id,
        "patient_id": h.patient_id,
        "owner_id": h.owner_id,
        "description": f"Biaya Rawat Inap {days} hari - {cage_label}",
        "total_amount": total_cost,
        "items": [
            {
                "item_type": "inpatient",
                "name": f"Rawat Inap {cage_label}",
                "quantity": days,
                "unit_price": daily_rate,
                "subtotal": total_cost,
            }
        ],
    }

    try:
        with httpx.Client(timeout=5.0) as client:
            res = client.post(
                f"{LARAVEL_API_URL}/internal/billing/auto-queue",
                json=payload,
                headers=headers,
            )
            if res.status_code not in (200, 201):
                print(f"[WARN] Auto-queue response ({res.status_code}): {res.text}")
            return res.status_code in (200, 201)
    except Exception as exc:
        print(f"[WARN] Gagal push tagihan inpatient #{h.id} ke auto-queue: {exc}")
        return False


def notify_inpatient_completed(h: Hospitalization) -> str:
    """Mengembalikan status WA: sent | simulated | disabled | failed."""
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "X-Internal-Token": INTERNAL_SERVICE_TOKEN,
    }

    payload = {
        "event_key": "inpatient_completed",
        "patient_id": h.patient_id,
        "owner_id": h.owner_id,
    }

    try:
        # Read timeout harus lebih lama dari timeout Laravel -> Fonnte (10 detik).
        with httpx.Client(timeout=httpx.Timeout(15.0, connect=3.0)) as client:
            res = client.post(
                f"{LARAVEL_API_URL}/internal/notifications/trigger-patient",
                json=payload,
                headers=headers,
            )
            if res.status_code != 200:
                print(f"[WARN] WA notification response ({res.status_code}): {res.text}")
                return "failed"
            return res.json().get("status", "failed")
    except Exception as exc:
        print(f"[WARN] Gagal mengirim trigger WA inpatient #{h.id}: {exc}")
        return "failed"

# ==================== Pydantic Schemas ====================

class CageCreate(BaseModel):
    code: str
    cage_type: str = "Standard"
    daily_rate: int = 150000
    status: str = "available"


class CageOut(CageCreate):
    id: int

    class Config:
        from_attributes = True


class AdmissionCreate(BaseModel):
    patient_id: int
    owner_id: Optional[int] = None
    cage_id: int
    diagnosis: Optional[str] = None
    notes: Optional[str] = None


class MonitoringCreate(BaseModel):
    monitoring_date: Optional[str] = None
    appetite: Optional[str] = None
    pip: Optional[str] = None
    pup: Optional[str] = None
    vomiting: Optional[bool] = False
    diarrhea: Optional[bool] = False
    temperature: Optional[str] = None
    medication_given: Optional[str] = None
    feeding_notes: Optional[str] = None
    notes: Optional[str] = None
    recorded_by: Optional[str] = None


class MonitoringOut(BaseModel):
    id: int
    hospitalization_id: int
    recorded_at: datetime
    temperature: Optional[str] = None
    medication_given: Optional[str] = None
    feeding_notes: Optional[str] = None
    notes: Optional[str] = None
    recorded_by: Optional[str] = None

    class Config:
        from_attributes = True


class DischargeInput(BaseModel):
    discharge_date: Optional[str] = None


class HospitalizationOut(BaseModel):
    id: int
    patient_id: int
    owner_id: Optional[int]
    cage_id: int
    admission_date: datetime
    discharge_date: Optional[datetime]
    diagnosis: Optional[str]
    notes: Optional[str]
    status: str
    total_days: int
    total_cost: int
    cage: Optional[CageOut] = None
    monitorings: List[MonitoringOut] = []

    class Config:
        from_attributes = True

# ==================== FastAPI App & Routes ====================

app = FastAPI(title="Florion Petcare - Inpatient Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "inpatient-service"}


# --- Cage Endpoints ---

@app.get("/cages", response_model=List[CageOut])
def list_cages(db: Session = Depends(get_db)):
    return db.query(Cage).order_by(Cage.code.asc()).all()


@app.post("/cages", response_model=CageOut)
def create_cage(payload: CageCreate, db: Session = Depends(get_db)):
    code_clean = payload.code.strip().upper()
    if not code_clean:
        raise HTTPException(status_code=422, detail="Kode kandang wajib diisi")
    existing = db.query(Cage).filter(Cage.code == code_clean).first()
    if existing:
        raise HTTPException(status_code=400, detail=f"Kode kandang {code_clean} sudah digunakan")
    cage = Cage(
        code=code_clean,
        cage_type=payload.cage_type.strip() or "Standard",
        daily_rate=max(0, int(payload.daily_rate)),
        status="available",
    )
    db.add(cage)
    db.commit()
    db.refresh(cage)
    return cage


# --- Hospitalization Endpoints ---

@app.get("/hospitalizations", response_model=List[HospitalizationOut])
def list_hospitalizations(status: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Hospitalization).options(
        joinedload(Hospitalization.cage),
        joinedload(Hospitalization.monitorings),
    )
    if status:
        if status in ("admitted", "inpatient"):
            query = query.filter(Hospitalization.status.in_(["admitted", "inpatient"]))
        else:
            query = query.filter(Hospitalization.status == status)
    return query.order_by(Hospitalization.admission_date.desc()).all()


@app.get("/hospitalizations/{hosp_id}", response_model=HospitalizationOut)
def get_hospitalization(hosp_id: int, db: Session = Depends(get_db)):
    hosp = (
        db.query(Hospitalization)
        .options(
            joinedload(Hospitalization.cage),
            joinedload(Hospitalization.monitorings),
        )
        .filter(Hospitalization.id == hosp_id)
        .first()
    )
    if not hosp:
        raise HTTPException(status_code=404, detail="Data rawat inap tidak ditemukan")
    return hosp


@app.post("/hospitalizations", response_model=HospitalizationOut)
def admit_patient(payload: AdmissionCreate, db: Session = Depends(get_db)):
    cage = db.query(Cage).filter(Cage.id == payload.cage_id).first()
    if not cage:
        raise HTTPException(status_code=404, detail="Kandang tidak ditemukan")
    if cage.status != "available":
        raise HTTPException(status_code=400, detail="Kandang sedang terisi atau dalam perawatan")

    hosp = Hospitalization(
        patient_id=payload.patient_id,
        owner_id=payload.owner_id,
        cage_id=payload.cage_id,
        diagnosis=payload.diagnosis,
        notes=payload.notes,
        status="admitted",
    )
    cage.status = "occupied"

    db.add(hosp)
    db.commit()
    db.refresh(hosp)
    return hosp


def _process_discharge(hosp_id: int, db: Session, discharge_date_str: Optional[str] = None):
    hosp = (
        db.query(Hospitalization)
        .options(joinedload(Hospitalization.cage))
        .filter(Hospitalization.id == hosp_id)
        .first()
    )
    if not hosp:
        raise HTTPException(status_code=404, detail="Data rawat inap tidak ditemukan")
    if hosp.status == "discharged":
        raise HTTPException(status_code=400, detail="Pasien sudah dipulangkan sebelumnya")

    now = datetime.utcnow()
    if discharge_date_str:
        try:
            parsed = datetime.strptime(discharge_date_str[:10], "%Y-%m-%d")
            now = parsed.replace(hour=now.hour, minute=now.minute, second=now.second)
        except ValueError:
            pass

    delta = now - hosp.admission_date
    days = max(1, delta.days + (1 if delta.seconds > 0 else 0))
    daily_rate = hosp.cage.daily_rate if hosp.cage else 150000
    total_cost = days * daily_rate

    hosp.discharge_date = now
    hosp.status = "discharged"
    hosp.total_days = days
    hosp.total_cost = total_cost

    if hosp.cage:
        hosp.cage.status = "available"

    db.commit()
    db.refresh(hosp)

    pushed = push_inpatient_to_cashier(hosp, days, total_cost)
    wa_status = notify_inpatient_completed(hosp)

    return {
        "message": "Pasien berhasil dipulangkan",
        "hospitalization_id": hosp.id,
        "days": days,
        "total_cost": total_cost,
        "billing_summary": {
            "total_days": days,
            "daily_rate": daily_rate,
            "total_cost": total_cost,
        },
        "pushed_to_cashier": pushed,
        "wa_notified": wa_status == "sent",
        "wa_status": wa_status,
    }


@app.patch("/hospitalizations/{hosp_id}/discharge")
def discharge_patient_patch(
    hosp_id: int,
    payload: Optional[DischargeInput] = None,
    db: Session = Depends(get_db),
):
    return _process_discharge(hosp_id, db, payload.discharge_date if payload else None)


@app.post("/hospitalizations/{hosp_id}/discharge")
def discharge_patient_post(
    hosp_id: int,
    payload: Optional[DischargeInput] = None,
    db: Session = Depends(get_db),
):
    return _process_discharge(hosp_id, db, payload.discharge_date if payload else None)


# --- Daily Monitoring Endpoints ---

@app.get("/hospitalizations/{hosp_id}/monitorings", response_model=List[MonitoringOut])
def list_monitorings(hosp_id: int, db: Session = Depends(get_db)):
    return (
        db.query(Monitoring)
        .filter(Monitoring.hospitalization_id == hosp_id)
        .order_by(Monitoring.recorded_at.desc())
        .all()
    )


@app.post("/hospitalizations/{hosp_id}/monitorings", response_model=MonitoringOut)
def add_monitoring(hosp_id: int, payload: MonitoringCreate, db: Session = Depends(get_db)):
    hosp = db.query(Hospitalization).filter(Hospitalization.id == hosp_id).first()
    if not hosp:
        raise HTTPException(status_code=404, detail="Data rawat inap tidak ditemukan")

    recorded_at = datetime.utcnow()
    if payload.monitoring_date:
        try:
            parsed = datetime.strptime(payload.monitoring_date[:10], "%Y-%m-%d")
            recorded_at = parsed.replace(
                hour=recorded_at.hour,
                minute=recorded_at.minute,
                second=recorded_at.second,
            )
        except ValueError:
            pass

    feeding_parts = []
    if payload.appetite:
        feeding_parts.append(f"Nafsu Makan: {payload.appetite}")
    if payload.pip:
        feeding_parts.append(f"PIP: {payload.pip}")
    if payload.pup:
        feeding_parts.append(f"PUP: {payload.pup}")
    if payload.feeding_notes:
        feeding_parts.append(payload.feeding_notes)

    med_parts = []
    if payload.vomiting:
        med_parts.append("Muntah: Ya")
    if payload.diarrhea:
        med_parts.append("Diare: Ya")
    if payload.medication_given:
        med_parts.append(payload.medication_given)

    item = Monitoring(
        hospitalization_id=hosp_id,
        recorded_at=recorded_at,
        temperature=payload.temperature,
        feeding_notes=" • ".join(feeding_parts) if feeding_parts else None,
        medication_given=" • ".join(med_parts) if med_parts else None,
        notes=payload.notes,
        recorded_by=payload.recorded_by,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item
