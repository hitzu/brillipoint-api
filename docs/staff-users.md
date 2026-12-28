# Usuarios de staff

`POST /auth/signup` exige la sesión de una persona de staff. El primer usuario de una base vacía se crea en la base; los demás, con `curl`.

Las contraseñas se piden con `read -rs` para que no queden en pantalla ni en el historial de la terminal. Los ejemplos necesitan `jq`.

## Primer usuario de una base vacía

Usa la misma configuración de base que la API (`.env.local` o variables `DB_*`), con las migraciones ya aplicadas.

```bash
read -rs CREATE_USER_PASSWORD && export CREATE_USER_PASSWORD

CREATE_USER_ROLE=admin \
CREATE_USER_FIRST_NAME=Nombre \
CREATE_USER_LAST_NAME=Apellido \
CREATE_USER_EMAIL=persona@example.com \
CREATE_USER_PHONE=5555550100 \
pnpm run db:create-user

unset CREATE_USER_PASSWORD
```

`CREATE_USER_ROLE` acepta `admin` o `sales_agent`. El comando rechaza un correo que ya existe y `NODE_ENV=test`, porque esa configuración borra el esquema al conectarse.

También rechaza una base que no sea local. Si de verdad es la que quieres, confírmala por nombre: `CREATE_USER_CONFIRM_TARGET=<nombre de la base>`.

## Los demás usuarios

Inicia sesión con tu usuario y guarda el token. Al hacerlo, la sesión que ese usuario tenga abierta en otro lado ya no se podrá renovar y tendrá que volver a entrar.

```bash
API_URL=http://localhost:3000

export STAFF_EMAIL=tu-correo@example.com
read -rs STAFF_PASSWORD && export STAFF_PASSWORD

TOKEN=$(jq -n '{email: env.STAFF_EMAIL, password: env.STAFF_PASSWORD}' |
  curl -sS --fail-with-body "$API_URL/auth/login" \
    -H 'Content-Type: application/json' --data @- |
  jq -r '.accessAndRefreshToken.accessToken')
```

Crea el usuario:

```bash
read -rs NEW_USER_PASSWORD && export NEW_USER_PASSWORD

jq -n '{
  role: "sales_agent",
  firstName: "Nombre",
  lastName: "Apellido",
  email: "persona@example.com",
  password: env.NEW_USER_PASSWORD,
  phone: "5555550100"
}' |
  curl -sS --fail-with-body "$API_URL/auth/signup" \
    -H "Authorization: Bearer $TOKEN" \
    -H 'Content-Type: application/json' --data @- |
  jq '.userInfo // .'

unset STAFF_PASSWORD NEW_USER_PASSWORD TOKEN
```

- `201`: usuario creado. La respuesta también trae los tokens del usuario nuevo; el ejemplo muestra solo sus datos.
- `401`: falta el token o ya no es válido.
- `409`: el correo ya está en uso.

## Pruebas de Bruno

`pnpm run test:e2e:bruno` crea su propio usuario de staff en la base local, con credenciales generadas para cada corrida. La API debe usar esa misma base.
