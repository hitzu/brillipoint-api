# Datos de prueba

`pnpm run db:seed:demo` deja una base local lista para probar: la crea si no existe, corre las migraciones y siembra datos ficticios. Lo usan los comandos `yarn staging` y `yarn e2e` de `bookandsign-front`.

```bash
DB_NAME=bookandsign_staging pnpm run db:seed:demo
DB_NAME=bookandsign_staging pnpm run db:seed:demo --reset
```

- Sin `--reset` completa lo que falte y no duplica. Con `--reset` borra la base y la vuelve a crear; detén antes la API que la use.
- Solo acepta `bookandsign_staging` y `bookandsign_e2e` en la máquina local, con un sufijo opcional (`bookandsign_e2e_issue_33`). Rechaza cualquier otra base, incluida `bookandsign_dev`.
- Siembra un usuario de staff, una marca, un paquete, un extra y un contrato con anticipo y fecha futura. Los valores están en `DEMO`, en `src/database/seeds/demo-seed.ts`.
- Los datos son siempre los mismos. Solo cambia la fecha del evento: 60 días después de sembrar, y se vuelve a mover cuando ya pasó.
