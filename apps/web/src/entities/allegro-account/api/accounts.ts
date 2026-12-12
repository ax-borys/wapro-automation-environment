import { ApiError } from '@/entities/error';
import { client } from '@/lib/client';

const accounts = client.allegro.accounts;
const byName = (name: string) => ({ param: { name } });

export async function fetchAllegroAccounts() {
   const response = await accounts.$get();

   if (!response.ok) {
      const { error } = await response.json();
      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}

export async function connectAllegroAccount(name: string) {
   const response = await accounts.$post({ json: { name } });

   if (!response.ok) {
      const { error } = await response.json();
      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}

export async function reauthorizeAllegroAccount(name: string) {
   const response = await accounts[':name'].authorization.$post(byName(name));

   if (!response.ok) {
      const { error } = await response.json();
      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}

export async function checkAllegroAuthorization(name: string) {
   const response = await accounts[':name'].authorization.check.$post(
      byName(name),
   );

   if (!response.ok) {
      const { error } = await response.json();
      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}

export async function disconnectAllegroAccount(name: string) {
   const response = await accounts[':name'].$delete(byName(name));

   if (!response.ok) {
      const { error } = await response.json();
      throw new ApiError(error);
   }

   const { data } = await response.json();

   return data;
}
