import express from 'express';
import { membersDb } from '../db.js';
import { mysqlDb } from '../mysql.js';

const router = express.Router();

function extractDepartment(label) {
  if (!label) return '';
  const departments = ['CSE', 'ECE', 'MECH', 'EEE', 'CIVIL', 'AIDS', 'CE', 'CS', 'CS&E', 'CSEH', 'AEI', 'IT'];
  const upperLabel = String(label).toUpperCase();
  const compactLabel = upperLabel.replace(/[^A-Z]/g, '');

  if (upperLabel.includes('ARTIFICIAL INTELLIGENCE') && upperLabel.includes('DATA SCIENCE')) return 'AI & DS';
  if (compactLabel.includes('AIDS') || compactLabel.includes('AIDATASCIENCE')) return 'AI & DS';

  for (const dept of departments) {
    const escaped = dept.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'i');
    if (re.test(upperLabel)) return dept;
  }

  if (upperLabel.includes('COMPUTER') && upperLabel.includes('ENGINEER')) return 'CSE';
  if (upperLabel.includes('ELECTRON') && upperLabel.includes('COMM')) return 'ECE';
  if (upperLabel.includes('MECHAN') || upperLabel.includes('MECH')) return 'MECH';
  return '';
}

function getDepartmentFromMember(member) {
  if (!member) return '';
  const candidates = [
    member.basic?.department,
    member.basic?.dept,
    member.basic?.label,
    member.basic?.course,
    member.searchHelper?.stream,
    member.searchHelper?.course,
    member.educationDetails?.[0]?.stream,
    member.educationDetails?.[0]?.course,
    member.education_details?.[0]?.stream,
    member.education_details?.[0]?.department,
    member.education_details?.[0]?.dept,
    member.education_details?.[0]?.course,
    member.workDetails?.[0]?.department,
    member.department,
    member.dept
  ];

  for (const c of candidates) {
    if (!c) continue;
    const dept = extractDepartment(c);
    if (dept) return dept;
    const str = String(c).trim();
    if (str.length > 0 && str.length <= 24) return str;
  }
  return '';
}

function getMemberName(member) {
  if (!member) return '';
  const candidates = [
    member.basic?.name,
    member.basic?.full_name,
    member.basic?.fullName,
    member.name,
    member.full_name,
    member.fullName,
    member.searchHelper?.name
  ];

  for (const candidate of candidates) {
    const value = String(candidate || '').trim();
    if (value) return value;
  }
  return '';
}

function getMemberEmail(member) {
  return String(
    member?.basic?.email ||
    member?.basic?.email_id ||
    member?.searchHelper?.email ||
    member?.email ||
    ''
  ).trim();
}

function getMemberMobile(member) {
  return String(
    member?.contactDetails?.mobile ||
    member?.contact_details?.mobile ||
    member?.contactDetails?.home ||
    member?.contact_details?.home ||
    member?.mobile ||
    member?.phone ||
    ''
  ).trim();
}

// GET /api - Quick API health/status check
router.get('/', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Backend running - Alumni Success Stories & SSO modules integrated'
  });
});

// GET /api/member-by-email?email=... - Lookup alumni details by email after SSO
router.get('/member-by-email', async (req, res) => {
  try {
    const { email } = req.query;
    if (!email || !String(email).trim()) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    let member = null;

    if (mysqlDb.isAvailable()) {
      try {
        member = await mysqlDb.getMemberByEmail(normalizedEmail);
      } catch (dbErr) {
        console.warn('MySQL member-by-email lookup warning:', dbErr.message);
      }
    }

    if (!member) {
      member = membersDb.findOne(m => getMemberEmail(m).toLowerCase() === normalizedEmail);
    }

    if (!member) {
      return res.json({ found: false });
    }

    return res.json({
      found: true,
      name: getMemberName(member),
      email: getMemberEmail(member) || normalizedEmail,
      contact_no: getMemberMobile(member),
      department: getDepartmentFromMember(member),
      batch:
        member.educationDetails?.[0]?.endYear ||
        member.education_details?.[0]?.end_year ||
        member.searchHelper?.endYear ||
        member.basic?.batch ||
        '',
      company: member.workDetails?.[0]?.company || member.searchHelper?.company || '',
      position: member.workDetails?.[0]?.position || member.searchHelper?.position || '',
      profileImage: member.pictures?.profile || member.pictures?.thumb || ''
    });
  } catch (error) {
    console.error('Error fetching member by email:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/emails - Get email suggestions
router.get('/emails', async (req, res) => {
  try {
    if (mysqlDb.isAvailable()) {
      const rows = await mysqlDb.query(
        "SELECT email FROM members WHERE email IS NOT NULL AND email != ''"
      );
      return res.json(rows.map(r => r.email).filter(Boolean));
    }

    const emails = membersDb.read().map(getMemberEmail).filter(Boolean);
    return res.json(emails);
  } catch (error) {
    console.error('Error fetching emails:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/names - Get member names with email
router.get('/names', async (req, res) => {
  try {
    if (mysqlDb.isAvailable()) {
      const rows = await mysqlDb.query(
        "SELECT name, email FROM members WHERE name IS NOT NULL AND email IS NOT NULL AND email != ''"
      );
      return res.json(rows.map(r => ({ name: r.name, email: r.email })));
    }

    const memberData = membersDb.read()
      .map(m => ({ name: getMemberName(m), email: getMemberEmail(m) }))
      .filter(m => m.name && m.email);
    return res.json(memberData);
  } catch (error) {
    console.error('Error fetching names:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/mobiles - Get member mobile number suggestions
router.get('/mobiles', async (req, res) => {
  try {
    if (mysqlDb.isAvailable()) {
      const rows = await mysqlDb.query(
        "SELECT mobile FROM contact_details WHERE mobile IS NOT NULL AND mobile != ''"
      );
      return res.json(rows.map(r => r.mobile).filter(Boolean));
    }

    const mobiles = membersDb.read().map(getMemberMobile).filter(Boolean);
    return res.json(mobiles);
  } catch (error) {
    console.error('Error fetching mobiles:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
