import { Lead } from '../types';

/**
 * Validates 10-digit Indian mobile number (Rule GR-06).
 * Must be 10 digits, typically starting with 6, 7, 8, or 9.
 */
export function validateMobile(mobile: string): {
  isValid: boolean;
  cleanMobile: string;
  error?: string;
} {
  const cleanMobile = mobile.trim().replace(/\D/g, '').slice(-10);

  if (cleanMobile.length !== 10) {
    return {
      isValid: false,
      cleanMobile,
      error: 'Mobile number must be a valid 10-digit Indian number.',
    };
  }

  // Check Indian mobile prefix: typically 6, 7, 8, 9
  if (!/^[6-9]\d{9}$/.test(cleanMobile)) {
    return {
      isValid: false,
      cleanMobile,
      error: 'Indian mobile number should start with 6, 7, 8, or 9.',
    };
  }

  return { isValid: true, cleanMobile };
}

/**
 * Validates Permanent Account Number (PAN) format (Rule GR-06).
 * Must match 5 letters, 4 digits, 1 letter: AAAAA9999A.
 */
export function validatePan(pan?: string): {
  isValid: boolean;
  error?: string;
} {
  if (!pan || !pan.trim()) {
    return { isValid: true }; // PAN is optional
  }

  const cleanPan = pan.trim().toUpperCase();
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

  if (!panRegex.test(cleanPan)) {
    return {
      isValid: false,
      error: 'PAN must be in valid format (e.g. AAAAA9999A).',
    };
  }

  return { isValid: true };
}

/**
 * Checks for duplicate leads by matching mobile number (last 10 digits),
 * email address, or PAN (Rule F02).
 */
export function checkDuplicates(
  leads: Lead[],
  mobile: string,
  email?: string,
  pan?: string,
  excludeLeadId?: string
): Lead[] {
  const cleanMobile = mobile.trim().replace(/\D/g, '').slice(-10);
  const cleanEmail = email?.trim().toLowerCase();
  const cleanPan = pan?.trim().toUpperCase();

  return leads.filter((lead) => {
    if (excludeLeadId && lead.id === excludeLeadId) return false;

    // Mobile duplicate match
    const leadMobile = lead.mobile.replace(/\D/g, '').slice(-10);
    if (cleanMobile && cleanMobile.length === 10 && leadMobile === cleanMobile) {
      return true;
    }

    // Email duplicate match
    if (cleanEmail && lead.email && lead.email.toLowerCase() === cleanEmail) {
      return true;
    }

    // PAN duplicate match
    if (cleanPan && lead.pan && lead.pan.toUpperCase() === cleanPan) {
      return true;
    }

    return false;
  });
}
