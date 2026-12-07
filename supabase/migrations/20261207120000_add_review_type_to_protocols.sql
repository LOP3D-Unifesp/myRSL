alter table protocols
  add column if not exists review_type text not null default 'systematic'
  check (review_type in ('systematic', 'scoping'));
