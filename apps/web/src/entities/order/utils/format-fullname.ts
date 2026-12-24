import type { Contact } from '@wae/contract';
import { contactNameOf } from '@wae/kernel';

/** The person's name, or the company's when there is no person. */
export const formatFullname = (
   contact: Pick<Contact, 'firstName' | 'lastName' | 'companyName'>,
): string => contactNameOf(contact) ?? 'No name given';
