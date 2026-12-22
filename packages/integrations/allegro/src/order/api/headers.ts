export type AuthOptions = {
   userAgent: string;
   accessToken: string;
};

export const allegroHeaders = ({ accessToken, userAgent }: AuthOptions) => ({
   Authorization: `Bearer ${accessToken}`,
   Accept: 'application/vnd.allegro.public.v1+json',
   'Content-Type': 'application/vnd.allegro.public.v1+json',
   'User-Agent': userAgent,
});
