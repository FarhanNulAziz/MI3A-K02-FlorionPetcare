from __future__ import annotations

import os
from datetime import datetime
from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, field_validator
from sqlalchemy import Column, DateTime, Float, Integer, String, Text, create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import Session, sessionmaker

# ==================== Konfigurasi Database ====================
DATABASE_URL = os.getenv(
    "DATABASE_URL", "mysql+pymysql://root:root@db:3306/florion_emr"
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# ==================== SQLAlchemy Models ====================
class MedicalRecord(Base):
    __tablename__ = "medical_records"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, nullable=False, index=True)
    doctor_id = Column(Integer, nullable=False)
    appointment_id = Column(Integer, nullable=True)
    doctor_name = Column(String(100), nullable=False)
    temperature = Column(Float, nullable=False)
    subjective = Column(Text, nullable=False)
    objective = Column(Text, nullable=False)
    assessment = Column(Text, nullable=False)
    plan = Column(Text, nullable=False)
    created_at = Column(DateTime, nullable=True, default=datetime.utcnow)
    updated_at = Column(
        DateTime, nullable=True, default=datetime.utcnow, onupdate=datetime.utcnow
    )


Base.metadata.create_all(bind=engine)


# ==================== Dependency Database ====================
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ==================== Pydantic Schemas ====================
class MedicalRecordCreate(BaseModel):
    patient_id: int
    doctor_id: Optional[int] = 0
    appointment_id: Optional[int] = None
    doctor_name: Optional[str] = "Dokter"
    temperature: Optional[float] = 0.0
    subjective: Optional[str] = "-"
    objective: Optional[str] = "-"
    assessment: Optional[str] = "-"
    plan: Optional[str] = "-"

    @field_validator("patient_id", "doctor_id", "appointment_id", mode="before")
    @classmethod
    def parse_int_fields(cls, v):
        if v is None or v == "":
            return None
        return int(v)

    @field_validator("temperature", mode="before")
    @classmethod
    def parse_temperature(cls, v):
        if v is None or v == "":
            return 0.0
        return float(v)

    @field_validator("doctor_name", "subjective", "objective", "assessment", "plan", mode="before")
    @classmethod
    def parse_text_fields(cls, v):
        if v is None:
            return None
        return str(v)


class MedicalRecordResponse(BaseModel):
    id: int
    patient_id: int
    doctor_id: int
    appointment_id: Optional[int] = None
    doctor_name: str
    temperature: float
    subjective: str
    objective: str
    assessment: str
    plan: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# ==================== FastAPI App ====================
app = FastAPI(title="Florion Petcare - EMR Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "emr-service"}


@app.get("/medical-records")
def get_all_medical_records(
    start_date: Optional[str] = Query(None),
    end_date: Optional[str] = Query(None),
    patient_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    query = db.query(MedicalRecord)

    if patient_id is not None:
        query = query.filter(MedicalRecord.patient_id == patient_id)

    if start_date:
        try:
            start_dt = datetime.strptime(f"{start_date} 00:00:00", "%Y-%m-%d %H:%M:%S")
            query = query.filter(MedicalRecord.created_at >= start_dt)
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Format start_date harus YYYY-MM-DD"
            )

    if end_date:
        try:
            end_dt = datetime.strptime(f"{end_date} 23:59:59", "%Y-%m-%d %H:%M:%S")
            query = query.filter(MedicalRecord.created_at <= end_dt)
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Format end_date harus YYYY-MM-DD"
            )

    records = query.order_by(MedicalRecord.created_at.desc()).all()
    data = [MedicalRecordResponse.model_validate(r).model_dump() for r in records]
    return {"success": True, "data": data}


@app.post("/medical-records", status_code=201)
async def create_medical_record(
    request: Request,
    payload: MedicalRecordCreate,
    db: Session = Depends(get_db),
):
    raw_body = {}
    try:
        body_json = await request.json()
        if isinstance(body_json, dict):
            raw_body = body_json
    except Exception:
        raw_body = {}

    data = payload.model_dump()

    doctor_name = (
        data["doctor_name"].strip()
        if isinstance(data.get("doctor_name"), str) and data["doctor_name"].strip()
        else str(raw_body.get("doctor_name") or "Dokter")
    )

    record = MedicalRecord(
        patient_id=data["patient_id"],
        doctor_id=data["doctor_id"] if data["doctor_id"] is not None else 0,
        appointment_id=data["appointment_id"],
        doctor_name=doctor_name,
        temperature=data["temperature"] if data["temperature"] is not None else 0.0,
        subjective=data["subjective"] if data["subjective"] else "-",
        objective=data["objective"] if data["objective"] else "-",
        assessment=data["assessment"] if data["assessment"] else "-",
        plan=data["plan"] if data["plan"] else "-",
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return {
        "success": True,
        "data": MedicalRecordResponse.model_validate(record).model_dump(),
    }


@app.get("/patients/{patient_id}/medical-records")
def get_patient_medical_records(patient_id: int, db: Session = Depends(get_db)):
    records = (
        db.query(MedicalRecord)
        .filter(MedicalRecord.patient_id == patient_id)
        .order_by(MedicalRecord.created_at.desc())
        .all()
    )
    data = [MedicalRecordResponse.model_validate(r).model_dump() for r in records]
    return {"success": True, "data": data}


@app.get("/medical-records/{record_id}")
def get_medical_record_detail(record_id: int, db: Session = Depends(get_db)):
    record = db.query(MedicalRecord).filter(MedicalRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Rekam medis tidak ditemukan")
    return {
        "success": True,
        "data": MedicalRecordResponse.model_validate(record).model_dump(),
    }
