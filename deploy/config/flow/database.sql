-- The PostgreSQL entrypoint runs this only on an empty data volume.
\set ON_ERROR_STOP on
\getenv flow_password FLOW_POSTGRES_PASSWORD
CREATE ROLE flow LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION PASSWORD :'flow_password';
\unset flow_password
CREATE DATABASE flow OWNER flow TEMPLATE template0;
REVOKE ALL ON DATABASE flow FROM PUBLIC;
REVOKE CONNECT ON DATABASE clarity FROM PUBLIC;
