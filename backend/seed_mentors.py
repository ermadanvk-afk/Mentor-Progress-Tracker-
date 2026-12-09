import asyncio
from datetime import datetime, timezone
from sqlalchemy import select

from app.database import AsyncSessionLocal, init_db
from app.models import Mentee, User

MENTORS_DATA = [
    {
        "name": "Shubham Asare",
        "email": "shubhamasare09@gmail.com",
        "mentees": ["Tukeshwari Sahu", "Harsh", "Nokesh", "Bhumika", "Hansani Verma"],
    },
    {
        "name": "Divit Sharma",
        "email": "divits@iitbhilai.ac.in",
        "mentees": ["KEWAL", "KUSUM SAKAR", "Savita Kaushik", "AANCHAL", "DIPA BARLE"],
    },
    {
        "name": "Saksham Debadwar",
        "email": "sakshamdebadwar@gmail.com",
        "mentees": ["Ayush Karhade", "Dewanshi Maskae", "Diksha Bramhankar", "Dipak Muneshwar", "Himanshu Dongarwar"],
    },
    {
        "name": "Atharva Om Sarwade",
        "email": "atharvaos@iitbhilai.ac.in",
        "mentees": ["Aayushi Uke", "Alisha Ramteke", "Aryan Kotangale", "Atharv Karhade", "Chhaya Kolhe"],
    },
    {
        "name": "Parth Phalak",
        "email": "b26ds029@iitbhilai.ac.in",
        "mentees": ["Govardhan Gobade", "Shrikant Shahare", "Anchal kashyap", "Gopi Deshmukh", "Siddhant Jambhulkar"],
    },
    {
        "name": "Aarush Amit Deshpande",
        "email": "aadeshpand@iitbhilai.ac.in",
        "mentees": ["Punam Borkar", "Rajjat Kambale", "Samir Muneshwar", "Sangharsh Kotangale", "Sneha Balbudhe", "Ujwala Sonwane"],
    },
    {
        "name": "Suraj Satish Deshmukh",
        "email": "surajdeshmukh.bme@gmail.com",
        "mentees": ["Kashish Mahalgave", "Nandini Karemore", "Samiksha Tekam", "Trupti Shende", "Vaishnavi Gokhale", "Shamama Mohammad"],
    },
    {
        "name": "Aarya Haldankar",
        "email": "havinod@iitbhilai.ac.in",
        "mentees": ["Durga Doye", "Harshu Sapate", "Pooja Selukar", "Ritik Bante", "Sayali Lilhare", "Shravani Bagde"],
    },
    {
        "name": "Shivam Mishra",
        "email": "shivamm.codes@gmail.com",
        "mentees": ["Anjali Donode", "Sakshi Bhure", "Sayali Tawade", "Shruti Kuthe", "VRUSHIK BHAISARE"],
    },
    {
        "name": "Sanyukta Anil Mohod",
        "email": "sanyuktamohod0@gmail.com",
        "mentees": ["Bhumika Burbade", "Rohit Meshram", "Sneha Bashine", "Linakshi Yadav", "Babli Vatti"],
    },
]


async def seed() -> None:
    await init_db()
    now = datetime.now(timezone.utc)
    mentors_created = 0
    mentees_created = 0

    async with AsyncSessionLocal() as db:
        for entry in MENTORS_DATA:
            email = entry["email"].strip().lower()
            res = await db.execute(select(User).where(User.email == email))
            user = res.scalar_one_or_none()

            if user is None:
                user = User(
                    email=email,
                    name=entry["name"].strip(),
                    role="polestar",
                    status="approved",
                    approved_at=now,
                )
                db.add(user)
                await db.flush()
                mentors_created += 1
            else:
                user.name = entry["name"].strip()
                user.status = "approved"
                user.approved_at = user.approved_at or now

            existing_res = await db.execute(
                select(Mentee.name).where(Mentee.polestar_id == user.id, Mentee.is_active.is_(True))
            )
            existing_names = {row[0].strip().lower() for row in existing_res.all()}

            for m_name in entry["mentees"]:
                clean_name = m_name.strip()
                if clean_name.lower() not in existing_names:
                    db.add(Mentee(name=clean_name, polestar_id=user.id, is_active=True))
                    existing_names.add(clean_name.lower())
                    mentees_created += 1

        await db.commit()

    print(f"Seed complete: {mentors_created} new mentor(s) added, {mentees_created} new mentee(s) added.")


if __name__ == "__main__":
    asyncio.run(seed())
