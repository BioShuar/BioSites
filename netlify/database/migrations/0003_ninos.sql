-- Adultos y niños se cuentan por separado, con las edades para preparar el recorrido y la comida.
ALTER TABLE reservas RENAME COLUMN reducidos TO ninos;
ALTER TABLE reservas ADD COLUMN edades TEXT NOT NULL DEFAULT '';
ALTER TABLE visitas ADD COLUMN ninos INTEGER NOT NULL DEFAULT 0 CHECK (ninos >= 0 AND ninos <= personas);
