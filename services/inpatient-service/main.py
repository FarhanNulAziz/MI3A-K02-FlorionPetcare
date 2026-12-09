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
from sqlalchemy.orm import Session, relationship, sessionmaker

# Konfigurasi Database & Service URL
DATABASE_URL = os.getenv("DATABASE_URL", "mysql+pymysql://root:root@mysql:3306/florion_inpatient")
LARAVEL_API_URL = os.getenv("LARAVEL_API_URL", "http://nginx/api")
INTERNAL_SERVICE_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "")

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

# ==================== SQLAlchemy Models ====================

class Cage(Base):
    __tablename__ = "cages"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, nullable=False)
    cage_type = Column(String(50), default="Standard")  # Standard, ICU, Isolation
    daily_rate = Column(Integer, nullable=False, default=150000)
    status = Column(String(20), default="available")  # available, occupied, maintenance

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
    status = Column(String(20), default="admitted")  # admitted, discharged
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

# ==================== Helper Integrasi Auto-Queue Kasir ====================

def push_inpatient_to_cashier(h: Hospitalization, days: int, total_cost: int) -> bool:
    """Mengirim tagihan rawat inap ke POST /api/internal/billing/auto-queue di Laravel."""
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
    temperature: Optional[str] = None
    medication_given: Optional[str] = None
    feeding_notes: Optional[str] = None
    notes: Optional[str] = None
    recorded_by: Optional[str] = None


class MonitoringOut(MonitoringCreate):
    id: int
    hospitalization_id: int
    recorded_at: datetime

    class Config:
        from_attributes = True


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
    return db.query(Cage).all()


@app.post("/cages", response_model=CageOut)
def create_cage(payload: CageCreate, db: Session = Depends(get_db)):
    existing = db.query(Cage).filter(Cage.code == payload.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Kode kandang sudah digunakan")
    cage = Cage(**payload.model_dump())
    db.add(cage)
    db.commit()
    db.refresh(cage)
    return cage


# --- Hospitalization Endpoints ---

@app.get("/hospitalizations", response_model=List[HospitalizationOut])
def list_hospitalizations(status: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(Hospitalization)
    if status:
        query = query.filter(Hospitalization.status == status)
    return query.order_by(Hospitalization.admission_date.desc()).all()


@app.get("/hospitalizations/{hosp_id}", response_model=HospitalizationOut)
def get_hospitalization(hosp_id: int, db: Session = Depends(get_db)):
    hosp = db.query(Hospitalization).filter(Hospitalization.id == hosp_id).first()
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


def _process_discharge(hosp_id: int, db: Session):
    hosp = db.query(Hospitalization).filter(Hospitalization.id == hosp_id).first()
    if not hosp:
        raise HTTPException(status_code=404, detail="Data rawat inap tidak ditemukan")
    if hosp.status == "discharged":
        raise HTTPException(status_code=400, detail="Pasien sudah dipulangkan sebelumnya")

    now = datetime.utcnow()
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

    return {
        "message": "Pasien berhasil dipulangkan",
        "hospitalization_id": hosp.id,
        "days": days,
        "total_cost": total_cost,
        "pushed_to_cashier": pushed,
    }


# Mendukung PATCH maupun POST dari HospitalizationController::discharge
@app.patch("/hospitalizations/{hosp_id}/discharge")
def discharge_patient_patch(hosp_id: int, db: Session = Depends(get_db)):
    return _process_discharge(hosp_id, db)


@app.post("/hospitalizations/{hosp_id}/discharge")
def discharge_patient_post(hosp_id: int, db: Session = Depends(get_db)):
    return _process_discharge(hosp_id, db)


# --- Daily Monitoring Endpoints (sesuai /hospitalizations/{id}/monitorings) ---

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

    item = Monitoring(hospitalization_id=hosp_id, **payload.model_dump())
    db.add(item)
    db.commit()
    db.refresh(item)
    return item
