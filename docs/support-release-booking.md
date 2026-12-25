# Soporte: liberar una fecha bloqueada por una reserva residual

Úsalo solo cuando una fecha sigue ocupada y ya no hay una venta que la sostenga. Requiere acceso a la base con permiso de escritura. Las horas se muestran en hora de Ciudad de México.

## Cuándo NO usarlo

- El contrato es del flujo nuevo (`origin = 'quoter'`): usa «Cancelar» en la lista de contratos. Libera la fecha y conserva el historial.
- El contrato sigue vigente (`confirmed`, `active`): la fecha está vendida. Si hay duda, confirma con quien vendió.

## Cuándo sí

- Contrato del sistema anterior (`origin = 'legacy'`) cancelado: cancelar no libera su fecha.
- Reserva sin contrato que nadie del equipo reconoce como apartado vigente.

## 1. Encontrar la reserva

Cambia la fecha del ejemplo por la bloqueada.

```sql
SELECT b.id AS booking_id, b.event_date, b.title,
       b.service_starts_at AT TIME ZONE 'America/Mexico_City' AS starts_at,
       b.service_ends_at AT TIME ZONE 'America/Mexico_City' AS ends_at,
       b.contract_id, c.client_name, c.status AS contract_status, c.origin
FROM bookings b
LEFT JOIN contracts c ON c.id = b.contract_id
WHERE b.event_date = DATE '2027-02-14' AND b.deleted_at IS NULL
ORDER BY b.service_starts_at;
```

Un horario nocturno termina al día siguiente: revisa también la fecha anterior.

## 2. Liberarla

Cambia `0` por el `booking_id` encontrado. La condición impide tocar ventas vigentes o del flujo nuevo.

```sql
BEGIN;

UPDATE bookings b SET deleted_at = now()
WHERE b.id = 0
  AND b.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM contracts c
    WHERE c.id = b.contract_id
      AND (c.origin = 'quoter' OR c.status <> 'cancelled')
  )
RETURNING b.id, b.event_date, b.title;
```

Si devuelve exactamente la reserva esperada, ejecuta `COMMIT;`. En cualquier otro caso, `ROLLBACK;` y no insistas: revisa el contrato.

Nunca uses `DELETE`: la baja con `deleted_at` se puede deshacer.

Si la fecha la sostiene un contrato del sistema anterior que no está cancelado, este procedimiento no la libera: escálalo a desarrollo.

## 3. Verificar y registrar

La fecha debe aparecer libre en la agenda. Anota quién la liberó, cuándo, el `booking_id` y el motivo.

Para deshacer, confirma primero con la consulta del paso 1 que nadie vendió ese horario y ejecuta:

```sql
UPDATE bookings SET deleted_at = NULL WHERE id = 0;
```

## Enlaces y contratos anteriores

No hay migración. Los enlaces `/reserva/{token}` ya entregados siguen abriendo su contrato, aunque no tenga anticipo, y los contratos del sistema anterior se siguen consultando en la lista de contratos. Liberar una reserva no borra el contrato, sus pagos ni su enlace.
