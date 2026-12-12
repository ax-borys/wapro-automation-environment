import { runtimeError } from '@wae/core';
import type { WaproConfig } from '@wae/types';

/** A required numeric env var; throws at startup when it is missing or not a number. */
function requiredNumber(name: string): number {
   const raw = process.env[name];

   if (!raw) throw runtimeError(`${name} is not provided.`);

   const value = Number(raw);

   if (Number.isNaN(value)) {
      throw runtimeError(`Failed to parse number from ${name}.`);
   }

   return value;
}

export const waproConfig: WaproConfig = {
   companyId: requiredNumber('WAPRO_COMPANY_ID'),
   cashRegisterId: requiredNumber('WAPRO_CASH_REGISTER_ID'),
   bankAccountNumber: requiredNumber('WAPRO_BANK_ACCOUNT_NUMBER_ID'),
   userId: requiredNumber('WAPRO_USER_ID'),
   counterPartyId: requiredNumber('WAPRO_COUNTER_PARTY_ID'),
   stockId: requiredNumber('WAPRO_STOCK_ID'),
};
