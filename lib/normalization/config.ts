// Normalization constants — shared between API and CLI scripts

export const TARGET_AVG = 5.4; // Center of the normalized scale
export const MIN_REVIEWS_THRESHOLD = 2; // Minimum reviews shown in reviewer analytics
export const MIN_REVIEW_VALUE_THRESHOLD = 4.0; // Minimum average review value to be considered for acceptance
export const SHRINKAGE_K = 10; // Pull sparse reviewer stats toward the global mean and spread
export const MIN_REVIEWER_SD = 0.5; // Floor so a reviewer who always gives the same score still has a spread

// Confidence score weights
export const CONFIDENCE_WEIGHTS = {
  reviewCount: 0.4, // 40% weight for review count factor
  agreement: 0.4, // 40% weight for reviewer agreement factor
  reliability: 0.2, // 20% weight for reviewer reliability factor
} as const;

export const MAX_REVIEWS_FOR_CONFIDENCE = 2; // Cap for review count weight calculation
