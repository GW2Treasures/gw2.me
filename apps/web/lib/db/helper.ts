/** Prisma filter matching only records that are not expired. This has to be called for every query, so it uses the current time. */
export function notExpired(now = new Date()) {
  return {
    OR: [
      { expiresAt: { gte: now }},
      { expiresAt: null }
    ]
  };
}
