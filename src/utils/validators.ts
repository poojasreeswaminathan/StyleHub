export const isValidEmail = (email: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
};

export const isValidIndianMobile = (mobile: string): boolean => {
  const digits = mobile.replace(/\D/g, '');
  return /^[6-9]\d{9}$/.test(digits);
};

export const isValidIndianPincode = (pincode: string): boolean => {
  return /^[1-9]\d{5}$/.test(pincode.trim());
};

// Mock Indian pincode region lookup for realistic delivery estimates
export const lookupPincodeRegion = (
  pincode: string
): { valid: boolean; city: string; state: string; deliveryDays: number; codAvailable: boolean } => {
  if (!isValidIndianPincode(pincode)) {
    return { valid: false, city: '', state: '', deliveryDays: 0, codAvailable: false };
  }

  const first = pincode[0];
  const regions: Record<string, { city: string; state: string; days: number }> = {
    '1': { city: 'New Delhi / NCR', state: 'Delhi', days: 3 },
    '2': { city: 'Lucknow / Noida', state: 'Uttar Pradesh', days: 4 },
    '3': { city: 'Ahmedabad / Jaipur', state: 'Gujarat / Rajasthan', days: 4 },
    '4': { city: 'Mumbai / Pune', state: 'Maharashtra', days: 2 },
    '5': { city: 'Bengaluru / Hyderabad', state: 'Karnataka / Telangana', days: 3 },
    '6': { city: 'Chennai / Kochi', state: 'Tamil Nadu / Kerala', days: 3 },
    '7': { city: 'Kolkata / Bhubaneswar', state: 'West Bengal / Odisha', days: 4 },
    '8': { city: 'Patna / Ranchi', state: 'Bihar / Jharkhand', days: 5 },
    '9': { city: 'APS Region', state: 'India', days: 6 },
  };

  const match = regions[first] ?? { city: 'Metro Hub', state: 'India', days: 4 };
  return {
    valid: true,
    city: match.city,
    state: match.state,
    deliveryDays: match.days,
    codAvailable: first !== '9',
  };
};
