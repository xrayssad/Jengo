-- Let the listings table accept the category ids the app already sends.
-- Keeps the older ids so existing rows stay valid.

alter table public.listings drop constraint if exists listings_category_check;

alter table public.listings add constraint listings_category_check
  check (category = any (array[
    'chumba_nyumba'::text,
    'rooms-houses'::text,
    'apartment_airbnb'::text,
    'store_godown'::text,
    'frame'::text,
    'vifaa'::text,
    'plots'::text,
    'ramani'::text
  ]));
