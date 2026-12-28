enum ErrorMessages {
  SIGNUP_EMAIL_IN_USE = 'SIGNUP_EMAIL_IN_USE',
  LOGIN_BAD_CREDENTIAL = 'LOGIN_BAD_CREDENTIAL',
  USER_NOT_FOUND = 'USER_NOT_FOUND',
  WRONG_OTP = 'WRONG_OTP',
  AUTHORIZATION_REQUIRED = 'AUTHORIZATION_REQUIRED',
  EMAIL_IS_NOT_VERIFIED = 'EMAIL_IS_NOT_VERIFIED',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  INVALID_TOKEN = 'INVALID_TOKEN',
  BAD_TOKEN_FORMAT = 'BAD_TOKEN_FORMAT',
  AUTHORIZATION_FAILED = 'AUTHORIZATION_FAILED',
  ALREADY_VERIFIED_EMAIL = 'ALREADY_VERIFIED_EMAIL',
  ACCESS_DENIED = 'ACCESS_DENIED',
  GENERATE_TOKEN_ERROR = 'GENERATE_TOKEN_ERROR',
  JWT_SECRET_NOT_FOUND = 'JWT_SECRET_NOT_FOUND',
  PRODUCT_NOT_FOUND = 'PRODUCT_NOT_FOUND',
  PACKAGE_NOT_FOUND = 'PACKAGE_NOT_FOUND',
  EXTRA_NOT_FOUND = 'EXTRA_NOT_FOUND',
  PACKAGE_ID_REQUIRED = 'PACKAGE_ID_REQUIRED',
  BRAND_ID_REQUIRED = 'BRAND_ID_REQUIRED',
  TERM_NOT_FOUND = 'TERM_NOT_FOUND',
  PACKAGE_TERM_NOT_FOUND = 'PACKAGE_TERM_NOT_FOUND',
  BRAND_TERM_NOT_FOUND = 'BRAND_TERM_NOT_FOUND',
  TERM_CODE_ALREADY_EXISTS = 'TERM_CODE_ALREADY_EXISTS',
  BRAND_NOT_FOUND = 'BRAND_NOT_FOUND',
  SLOT_NOT_FOUND = 'SLOT_NOT_FOUND',
  SLOT_NOT_AVAILABLE = 'SLOT_NOT_AVAILABLE',
  SLOT_ALREADY_BOOKED = 'SLOT_ALREADY_BOOKED',
  INVALID_PERIOD = 'INVALID_PERIOD',
  PRODUCT_CREATE_ERROR = 'PRODUCT_CREATE_ERROR',
  SLOT_ALREADY_USED = 'SLOT_ALREADY_USED',
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  SUPABASE_STORAGE_NOT_CONFIGURED = 'SUPABASE_STORAGE_NOT_CONFIGURED',
  EVENT_NOT_FOUND = 'EVENT_NOT_FOUND',
  EVENT_KEY_ALREADY_EXISTS = 'EVENT_KEY_ALREADY_EXISTS',
  EVENT_CONTRACT_ALREADY_HAS_EVENT = 'EVENT_CONTRACT_ALREADY_HAS_EVENT',
  ENDPOINT_NOT_FOUND = 'ENDPOINT_NOT_FOUND',
  SESSION_NOT_FOUND = 'SESSION_NOT_FOUND',
  SESSION_ALREADY_EXISTS = 'SESSION_ALREADY_EXISTS',
  EVENT_EXPIRED = 'EVENT_EXPIRED',
  REQUIRED_SOURCE = 'REQUIRED_SOURCE',
  SESSION_ID_REQUIRED = 'SESSION_ID_REQUIRED',
  BOOKING_NOT_FOUND = 'BOOKING_NOT_FOUND',
  CONTRACT_NOT_FOUND = 'CONTRACT_NOT_FOUND',
  BOOKING_OVERLAP = 'BOOKING_OVERLAP',
  BOOKING_CONTRACT_ALREADY_HAS_EVENT = 'BOOKING_CONTRACT_ALREADY_HAS_EVENT',
  EVENT_THEME_NOT_FOUND = 'EVENT_THEME_NOT_FOUND',
  EXTRA_PRODUCT_INVALID = 'EXTRA_PRODUCT_INVALID',
  CATALOG_PRODUCT_NOT_FOUND = 'CATALOG_PRODUCT_NOT_FOUND',
  CATALOG_SERVICE_NOT_FOUND = 'CATALOG_SERVICE_NOT_FOUND',
  CATALOG_COMPONENT_INVALID = 'CATALOG_COMPONENT_INVALID',
  RULE_NOT_FOUND = 'RULE_NOT_FOUND',
  RULE_CATEGORY_NOT_FOUND = 'RULE_CATEGORY_NOT_FOUND',
  RULE_TARGET_NOT_FOUND = 'RULE_TARGET_NOT_FOUND',
  RULE_ASSIGNMENT_INVALID = 'RULE_ASSIGNMENT_INVALID',
  RULE_GROUP_NOT_FOUND = 'RULE_GROUP_NOT_FOUND',
  QUOTE_TEMPLATE_NOT_FOUND = 'QUOTE_TEMPLATE_NOT_FOUND',
  QUOTE_TEMPLATE_ITEM_INVALID = 'QUOTE_TEMPLATE_ITEM_INVALID',
  QUOTER_PROMOTION_NOT_FOUND = 'QUOTER_PROMOTION_NOT_FOUND',
  QUOTER_PROMOTION_INVALID = 'QUOTER_PROMOTION_INVALID',
  QUOTE_NOT_FOUND = 'QUOTE_NOT_FOUND',
  QUOTE_ITEM_INVALID = 'QUOTE_ITEM_INVALID',
  QUOTE_SCHEDULE_INVALID = 'QUOTE_SCHEDULE_INVALID',
  QUOTE_CONVERTED = 'QUOTE_CONVERTED',
  QUOTE_EXPIRED = 'QUOTE_EXPIRED',
  QUOTE_CANCELLED = 'QUOTE_CANCELLED',
  CONTRACT_DATA_MISSING = 'CONTRACT_DATA_MISSING',
  CONTRACT_ITEMS_LOCKED = 'CONTRACT_ITEMS_LOCKED',
  CONTRACT_NOT_DELETABLE = 'CONTRACT_NOT_DELETABLE',
  CONTRACT_CANCELLED = 'CONTRACT_CANCELLED',
  QUOTE_SCHEDULE_MISMATCH = 'QUOTE_SCHEDULE_MISMATCH',
  QUOTE_TEMPLATE_PROMOTION_INVALID = 'QUOTE_TEMPLATE_PROMOTION_INVALID',
  RULE_CATEGORY_ORDER_INVALID = 'RULE_CATEGORY_ORDER_INVALID',
  EVENT_LOOKUP_LIMIT_REACHED = 'EVENT_LOOKUP_LIMIT_REACHED',
}

export const EXCEPTION_RESPONSE: Record<
  ErrorMessages,
  { code: number; message: string }
> = {
  [ErrorMessages.SIGNUP_EMAIL_IN_USE]: {
    code: 1,
    message: 'account with this email exists',
  },
  [ErrorMessages.LOGIN_BAD_CREDENTIAL]: {
    code: 2,
    message: 'email or password is wrong',
  },
  [ErrorMessages.USER_NOT_FOUND]: {
    code: 3,
    message: 'user not found',
  },

  [ErrorMessages.WRONG_OTP]: {
    code: 4,
    message: 'OTP is not correct',
  },
  [ErrorMessages.AUTHORIZATION_REQUIRED]: {
    code: 6,
    message: 'login needed',
  },
  [ErrorMessages.EMAIL_IS_NOT_VERIFIED]: {
    code: 7,
    message: 'email verification needed',
  },
  [ErrorMessages.TOKEN_EXPIRED]: {
    code: 8,
    message: 'session expired',
  },
  [ErrorMessages.INVALID_TOKEN]: {
    code: 9,
    message: 'invalid token',
  },
  [ErrorMessages.BAD_TOKEN_FORMAT]: {
    code: 10,
    message: 'token format is invalid',
  },
  [ErrorMessages.AUTHORIZATION_FAILED]: {
    code: 11,
    message: 'authorization failed',
  },
  [ErrorMessages.ALREADY_VERIFIED_EMAIL]: {
    code: 12,
    message: 'email is already verified',
  },
  [ErrorMessages.ACCESS_DENIED]: {
    code: 13,
    message: 'access denied',
  },
  [ErrorMessages.GENERATE_TOKEN_ERROR]: {
    code: 14,
    message: 'error generating token',
  },
  [ErrorMessages.JWT_SECRET_NOT_FOUND]: {
    code: 15,
    message: 'JWT_SECRET is not found',
  },
  [ErrorMessages.PRODUCT_NOT_FOUND]: {
    code: 16,
    message: 'product not found',
  },
  [ErrorMessages.PACKAGE_NOT_FOUND]: {
    code: 17,
    message: 'package not found',
  },
  [ErrorMessages.EXTRA_NOT_FOUND]: {
    code: 41,
    message: 'extra not found',
  },
  [ErrorMessages.PACKAGE_ID_REQUIRED]: {
    code: 28,
    message: 'packageId is required when scope is package',
  },
  [ErrorMessages.BRAND_ID_REQUIRED]: {
    code: 39,
    message: 'brandId is required when scope is brand',
  },
  [ErrorMessages.TERM_NOT_FOUND]: {
    code: 18,
    message: 'term not found',
  },
  [ErrorMessages.PACKAGE_TERM_NOT_FOUND]: {
    code: 19,
    message: 'package term association not found',
  },
  [ErrorMessages.BRAND_TERM_NOT_FOUND]: {
    code: 40,
    message: 'brand term association not found',
  },
  [ErrorMessages.TERM_CODE_ALREADY_EXISTS]: {
    code: 20,
    message: 'term code already exists',
  },
  [ErrorMessages.BRAND_NOT_FOUND]: {
    code: 21,
    message: 'brand not found',
  },
  [ErrorMessages.SLOT_NOT_FOUND]: {
    code: 22,
    message: 'slot not found',
  },
  [ErrorMessages.SLOT_NOT_AVAILABLE]: {
    code: 23,
    message: 'slot not available for that date/period',
  },
  [ErrorMessages.SLOT_ALREADY_BOOKED]: {
    code: 24,
    message: 'slot is already booked with another contract',
  },
  [ErrorMessages.INVALID_PERIOD]: {
    code: 25,
    message: 'invalid period',
  },
  [ErrorMessages.PRODUCT_CREATE_ERROR]: {
    code: 26,
    message: 'error creating product',
  },
  [ErrorMessages.SLOT_ALREADY_USED]: {
    code: 27,
    message: 'slot is already used by another contract',
  },
  [ErrorMessages.INVALID_CREDENTIALS]: {
    code: 29,
    message: 'invalid credentials',
  },
  [ErrorMessages.SUPABASE_STORAGE_NOT_CONFIGURED]: {
    code: 30,
    message: 'supabase storage is not configured',
  },
  [ErrorMessages.EVENT_NOT_FOUND]: {
    code: 31,
    message: 'event not found',
  },
  [ErrorMessages.EVENT_KEY_ALREADY_EXISTS]: {
    code: 32,
    message: 'event key already exists',
  },
  [ErrorMessages.EVENT_CONTRACT_ALREADY_HAS_EVENT]: {
    code: 34,
    message: 'this contract already has an event',
  },
  [ErrorMessages.ENDPOINT_NOT_FOUND]: {
    code: 33,
    message: 'endpoint not found',
  },
  [ErrorMessages.SESSION_NOT_FOUND]: {
    code: 35,
    message: 'session not found',
  },
  [ErrorMessages.SESSION_ALREADY_EXISTS]: {
    code: 36,
    message: 'session already exists',
  },
  [ErrorMessages.EVENT_EXPIRED]: {
    code: 37,
    message: 'event has expired',
  },
  [ErrorMessages.REQUIRED_SOURCE]: {
    code: 38,
    message: 'source is required for gallery_opened and session_opened',
  },
  [ErrorMessages.SESSION_ID_REQUIRED]: {
    code: 38,
    message: 'sessionId is required for this event',
  },
  [ErrorMessages.BOOKING_NOT_FOUND]: {
    code: 42,
    message: 'booking not found',
  },
  [ErrorMessages.CONTRACT_NOT_FOUND]: {
    code: 43,
    message: 'contract not found',
  },
  [ErrorMessages.BOOKING_OVERLAP]: {
    code: 44,
    message: 'booking overlaps an existing booking',
  },
  [ErrorMessages.BOOKING_CONTRACT_ALREADY_HAS_EVENT]: {
    code: 45,
    message: 'this contract already has an event booking',
  },
  [ErrorMessages.EVENT_THEME_NOT_FOUND]: {
    code: 49,
    message: 'event theme not found',
  },
  [ErrorMessages.EXTRA_PRODUCT_INVALID]: {
    code: 50,
    message: 'extra products must exist and belong to the extra brand',
  },
  [ErrorMessages.CATALOG_PRODUCT_NOT_FOUND]: {
    code: 51,
    message: 'catalog product not found',
  },
  [ErrorMessages.CATALOG_SERVICE_NOT_FOUND]: {
    code: 52,
    message: 'catalog service not found',
  },
  [ErrorMessages.CATALOG_COMPONENT_INVALID]: {
    code: 53,
    message:
      'a component must be a product with a positive quantity or a descriptive text',
  },
  [ErrorMessages.RULE_NOT_FOUND]: {
    code: 54,
    message: 'operational rule not found',
  },
  [ErrorMessages.RULE_CATEGORY_NOT_FOUND]: {
    code: 55,
    message: 'rule category not found',
  },
  [ErrorMessages.RULE_TARGET_NOT_FOUND]: {
    code: 56,
    message: 'assigned brand, service or product not found',
  },
  [ErrorMessages.RULE_ASSIGNMENT_INVALID]: {
    code: 57,
    message:
      'a global rule has no assignments and a specific rule needs at least one',
  },
  [ErrorMessages.RULE_GROUP_NOT_FOUND]: {
    code: 58,
    message: 'rule group not found',
  },
  [ErrorMessages.QUOTE_TEMPLATE_NOT_FOUND]: {
    code: 59,
    message: 'quote template not found',
  },
  [ErrorMessages.QUOTE_TEMPLATE_ITEM_INVALID]: {
    code: 60,
    message:
      'a template item is one product or one service, and only services have custom contents',
  },
  [ErrorMessages.QUOTER_PROMOTION_NOT_FOUND]: {
    code: 61,
    message: 'quoter promotion not found',
  },
  [ErrorMessages.QUOTER_PROMOTION_INVALID]: {
    code: 62,
    message:
      'a promotion has one benefit: a percentage up to 100, an amount, or one gift',
  },
  [ErrorMessages.QUOTE_NOT_FOUND]: {
    code: 63,
    message: 'quote not found',
  },
  [ErrorMessages.QUOTE_ITEM_INVALID]: {
    code: 64,
    message:
      'a quote concept is a kept one, or an available product or service',
  },
  [ErrorMessages.QUOTE_SCHEDULE_INVALID]: {
    code: 65,
    message: 'a schedule has a start, an end and an event date',
  },
  [ErrorMessages.QUOTE_CONVERTED]: {
    code: 66,
    message: 'the quote already became a contract',
  },
  [ErrorMessages.QUOTE_EXPIRED]: {
    code: 67,
    message: 'the quote expired; extend it before selling it',
  },
  [ErrorMessages.QUOTE_CANCELLED]: {
    code: 68,
    message: 'the quote is cancelled',
  },
  [ErrorMessages.CONTRACT_DATA_MISSING]: {
    code: 69,
    message: 'data required to confirm the contract is missing',
  },
  [ErrorMessages.CONTRACT_ITEMS_LOCKED]: {
    code: 70,
    message: 'the concepts of this contract cannot be changed',
  },
  [ErrorMessages.CONTRACT_NOT_DELETABLE]: {
    code: 71,
    message: 'this contract cannot be deleted; cancel it instead',
  },
  [ErrorMessages.CONTRACT_CANCELLED]: {
    code: 72,
    message: 'the contract is cancelled',
  },
  [ErrorMessages.QUOTE_SCHEDULE_MISMATCH]: {
    code: 73,
    message: 'the schedule does not match the quote',
  },
  [ErrorMessages.QUOTE_TEMPLATE_PROMOTION_INVALID]: {
    code: 74,
    message: 'gift units are required only for gift promotions',
  },
  [ErrorMessages.RULE_CATEGORY_ORDER_INVALID]: {
    code: 75,
    message: 'the order must list every rule category exactly once',
  },
  [ErrorMessages.EVENT_LOOKUP_LIMIT_REACHED]: {
    code: 76,
    message: 'too many failed event lookups, try again later',
  },
};
