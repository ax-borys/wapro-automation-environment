import type { Contact } from '@wae/contract';

/** The person's name, or the company's when there is no person. */
export const formatFullname = ({
   firstName,
   lastName,
   companyName,
}: Pick<Contact, 'firstName' | 'lastName' | 'companyName'>): string =>
   firstName && lastName
      ? `${firstName} ${lastName}`
      : companyName || 'No name given';
