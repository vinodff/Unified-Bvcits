\getenv auth_password AUTH_PASSWORD
\getenv rest_password REST_PASSWORD
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator login noinherit password :'rest_password';
grant anon, authenticated, service_role to authenticator;
create role supabase_auth_admin login password :'auth_password';
create schema auth authorization supabase_auth_admin;
alter role supabase_auth_admin set search_path to auth;
grant usage on schema auth to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
