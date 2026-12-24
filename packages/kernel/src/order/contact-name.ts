import type { Contact } from '@wae/contract';

/**
 * The person's full name, or the company's when there is no person. null = none
 * known.
 */
export const contactNameOf = ({
   firstName,
   lastName,
   companyName,
}: Pick<Contact, 'firstName' | 'lastName' | 'companyName'>): string | null =>
   firstName && lastName ? `${firstName} ${lastName}` : companyName || null;
