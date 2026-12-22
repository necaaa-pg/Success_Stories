import crypto from 'crypto';
import { usersDb, membersDb } from '../db.js';
import { mysqlDb } from '../mysql.js';

/**
 * Look up an alumni member profile from MySQL (with JSON fallback) by email.
 */
export async function findMemberProfileByEmail(email) {
  if (!email) return null;
  const targetEmail = String(email).toLowerCase().trim();
  let alumniProfile = null;

  try {
    if (mysqlDb.isAvailable()) {
      alumniProfile = await mysqlDb.getMemberByEmail(targetEmail);
    }
  } catch (err) {
    console.warn('Alumni profile lookup warning:', err.message);
  }

  if (!alumniProfile) {
    try {
      const allMembers = membersDb.read();
      alumniProfile = allMembers.find((m) => {
        const email1 = m.basic?.email || m.basic?.email_id;
        const email2 = m.searchHelper?.email;
        return (
          (email1 && email1.toLowerCase().trim() === targetEmail) ||
          (email2 && email2.toLowerCase().trim() === targetEmail)
        );
      }) || null;
    } catch (err) {
      console.warn('JSON members lookup warning:', err.message);
    }
  }

  return alumniProfile;
}

/**
 * Format a user record safely for API responses and frontend AuthContext.
 */
export async function formatSafeUser(u) {
  if (!u) return null;
  const alumniProfile = await findMemberProfileByEmail(u.email);

  const fullName =
    alumniProfile?.basic?.name ||
    u.full_name ||
    u.fullName ||
    u.name ||
    (u.email ? u.email.split('@')[0] : 'Alumni');
  const mobile =
    u.phone_number ||
    u.mobile ||
    alumniProfile?.contactDetails?.mobile ||
    alumniProfile?.contact_details?.mobile ||
    '';
  const profileImage =
    alumniProfile?.pictures?.profile ||
    alumniProfile?.pictures?.thumb ||
    u.profile_image ||
    u.profileImage ||
    '';

  const rawDate =
    u.created_at ||
    u.createdAt ||
    alumniProfile?.membershipDetails?.[0]?.registeredOn;
  let createdAt = new Date().toISOString();
  if (rawDate) {
    const parsed = new Date(rawDate);
    if (!isNaN(parsed.getTime())) {
      createdAt = parsed.toISOString();
    }
  }

  return {
    id: u.id,
    fullName,
    name: fullName,
    email: u.email,
    role: u.role || 'USER',
    mobile,
    profileImage,
    googleId: u.google_id || u.googleId || null,
    authProvider: u.auth_provider || u.authProvider || 'local',
    isEmailVerified: Boolean(u.is_email_verified ?? u.emailVerified ?? true),
    isActive: Boolean(u.is_active ?? u.isActive ?? true),
    status: u.status || 'APPROVED',
    createdAt,
    alumniProfile: alumniProfile || null
  };
}

/**
 * Find an existing user by verified SSO email, or create a new ALUMNI user.
 * Never grants ADMIN automatically from email strings — existing DB role is preserved.
 */
export async function findOrCreateSsoUser({ email, name }) {
  const cleanEmail = String(email || '').toLowerCase().trim();
  if (!cleanEmail) {
    return { error: 'Verified email is required.' };
  }

  let user = null;
  if (mysqlDb.isAvailable()) {
    try {
      user = await mysqlDb.findUserByEmail(cleanEmail);
    } catch (dbErr) {
      console.warn('MySQL lookup warning in SSO:', dbErr.message);
    }
  }

  if (!user) {
    user = usersDb.findOne(
      (u) => u.email && u.email.toLowerCase().trim() === cleanEmail
    );
  }

  if (user) {
    const isActive = user.is_active ?? user.isActive ?? true;
    if (isActive === false || isActive === 0) {
      return { error: 'Your account is currently inactive.' };
    }
    return { user };
  }

  const member = await findMemberProfileByEmail(cleanEmail);
  const newId = `usr_sso_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const fullName =
    (name && String(name).trim()) ||
    member?.basic?.name ||
    cleanEmail.split('@')[0];

  const newUser = {
    id: newId,
    fullName,
    email: cleanEmail,
    role: 'ALUMNI',
    designation: member?.workDetails?.[0]?.position || 'Alumni Member',
    company: member?.workDetails?.[0]?.company || 'NEC Alumni',
    department:
      member?.educationDetails?.[0]?.department ||
      member?.educationDetails?.[0]?.stream ||
      'Engineering',
    graduationYear: member?.educationDetails?.[0]?.endYear || null,
    mobile: member?.contactDetails?.mobile || member?.contact_details?.mobile || '',
    profileImage: member?.pictures?.profile || member?.pictures?.thumb || '',
    authProvider: 'sso_vaave',
    emailVerified: true,
    isActive: true,
    status: 'APPROVED'
  };

  if (mysqlDb.isAvailable()) {
    try {
      const created = await mysqlDb.createUser({
        id: newUser.id,
        role: newUser.role,
        email: newUser.email,
        password_hash: null,
        full_name: newUser.fullName,
        phone_number: newUser.mobile,
        profile_image: newUser.profileImage,
        auth_provider: 'sso_vaave',
        is_email_verified: true,
        is_active: true,
        status: 'APPROVED'
      });
      if (created) {
        user = created;
      }
    } catch (dbErr) {
      console.warn('MySQL user creation warning in SSO:', dbErr.message);
    }
  }

  const existingJson = usersDb.findOne(
    (u) => u.email && u.email.toLowerCase().trim() === cleanEmail
  );
  if (!existingJson) {
    usersDb.insert(newUser);
  }

  return { user: user || existingJson || newUser };
}
