import type { Contact } from '@wae/contract';
import { contactNameOf } from '@wae/kernel';

/** What a buyer is called when nothing is known. */
export const NO_NAME = 'No name given';

/** The person's name, or the company's when there is no person. */
export const formatFullname = (
   contact: Pick<Contact, 'firstName' | 'lastName' | 'companyName'>,
): string => contactNameOf(contact) ?? NO_NAME;
