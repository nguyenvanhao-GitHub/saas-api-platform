import { Prisma } from '@prisma/client';

/** An organization of which the name, the slug or the email of the owner contains `search`. */
export function customerMatches(search: string): Prisma.OrganizationWhereInput {
  const contains = { contains: search, mode: 'insensitive' as const };
  return { OR: [{ name: contains }, { slug: contains }, { owner: { email: contains } }] };
}
