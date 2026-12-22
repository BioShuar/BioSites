CREATE TABLE usuarios (
  id SERIAL PRIMARY KEY,
  correo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  rol TEXT NOT NULL DEFAULT 'equipo' CHECK (rol IN ('propietario','equipo')),
  clave_hash TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  activo BOOLEAN NOT NULL DEFAULT TRUE,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE intentos_acceso (
  huella TEXT NOT NULL,
  momento TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX intentos_acceso_idx ON intentos_acceso (huella, momento);

CREATE TABLE ajustes (
  clave TEXT PRIMARY KEY,
  valor JSONB NOT NULL
);
INSERT INTO ajustes (clave, valor) VALUES
  ('capacidad_diaria', '40'),
  ('horas_anticipacion', '24'),
  ('tripadvisor_url', '""'),
  ('google_url', '""');

CREATE TABLE fechas_bloqueadas (
  fecha DATE PRIMARY KEY,
  motivo TEXT NOT NULL DEFAULT ''
);

CREATE TABLE reservas (
  id SERIAL PRIMARY KEY,
  codigo TEXT NOT NULL UNIQUE,
  experiencia TEXT NOT NULL,
  fecha DATE NOT NULL,
  adultos INTEGER NOT NULL CHECK (adultos >= 0),
  reducidos INTEGER NOT NULL DEFAULT 0 CHECK (reducidos >= 0),
  nombre TEXT NOT NULL,
  telefono TEXT NOT NULL,
  correo TEXT NOT NULL DEFAULT '',
  procedencia TEXT NOT NULL DEFAULT '',
  mensaje TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente','confirmada','completada','cancelada','no_asistio')),
  total NUMERIC(10,2),
  origen TEXT NOT NULL DEFAULT 'web',
  nota_interna TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now(),
  actualizado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX reservas_fecha_idx ON reservas (fecha);
CREATE INDEX reservas_estado_idx ON reservas (estado);

CREATE TABLE visitas (
  id SERIAL PRIMARY KEY,
  fecha DATE NOT NULL,
  nombre TEXT NOT NULL,
  procedencia TEXT NOT NULL DEFAULT '',
  personas INTEGER NOT NULL CHECK (personas > 0),
  experiencia TEXT NOT NULL DEFAULT '',
  como_nos_conocio TEXT NOT NULL DEFAULT '',
  nota TEXT NOT NULL DEFAULT '',
  reserva_id INTEGER UNIQUE REFERENCES reservas(id) ON DELETE SET NULL,
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX visitas_fecha_idx ON visitas (fecha);

CREATE TABLE resenas (
  id SERIAL PRIMARY KEY,
  nombre TEXT NOT NULL,
  procedencia TEXT NOT NULL DEFAULT '',
  experiencia TEXT NOT NULL DEFAULT '',
  puntuacion INTEGER NOT NULL CHECK (puntuacion BETWEEN 1 AND 5),
  texto TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente','publicada','oculta')),
  respuesta TEXT NOT NULL DEFAULT '',
  creado TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Analítica propia sin cookies: solo totales por día, nunca IP ni identificadores.
CREATE TABLE trafico (
  dia DATE NOT NULL,
  ruta TEXT NOT NULL,
  fuente TEXT NOT NULL,
  dispositivo TEXT NOT NULL,
  vistas INTEGER NOT NULL DEFAULT 0,
  sesiones INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, ruta, fuente, dispositivo)
);
CREATE TABLE eventos (
  dia DATE NOT NULL,
  nombre TEXT NOT NULL,
  ruta TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, nombre, ruta)
);

CREATE TABLE auditoria (
  id SERIAL PRIMARY KEY,
  usuario TEXT NOT NULL,
  accion TEXT NOT NULL,
  detalle TEXT NOT NULL DEFAULT '',
  momento TIMESTAMPTZ NOT NULL DEFAULT now()
);
