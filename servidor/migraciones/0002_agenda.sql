-- Fechas en las que se realizan las experiencias con agenda (camping). Cada fecha tiene su propio cupo y precio.
CREATE TABLE agenda (
  id SERIAL PRIMARY KEY,
  experiencia TEXT NOT NULL,
  inicio DATE NOT NULL,
  fin DATE NOT NULL,
  cupo INTEGER NOT NULL CHECK (cupo > 0),
  precio NUMERIC(10,2) CHECK (precio >= 0),
  nota TEXT NOT NULL DEFAULT '',
  abierta BOOLEAN NOT NULL DEFAULT TRUE,
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (experiencia, inicio),
  CHECK (fin >= inicio)
);
