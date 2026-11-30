# Instalar DERIVA con Docker

Hay dos formas de montarlo. Las dos usan la misma imagen (`ghcr.io/nuxx-g/deriva-web-game`), que GitHub Actions publica en cada push a `main`.

| Variante | Para qué | Carpeta |
|---|---|---|
| **A. Todo en uno** | Un único servidor con IP pública. Lo más sencillo. | [`todo-en-uno/`](todo-en-uno) |
| **B. Dos servidores** | Un **frontal** barato abierto a internet que solo reenvía el tráfico, y un **pesado** (por ejemplo, el ordenador de casa) que ejecuta todo. Se conectan por **Tailscale**: el pesado no abre ningún puerto. | [`frontal/`](frontal) + [`pesado/`](pesado) |

```mermaid
flowchart LR
  J[Jugadores] -- HTTPS / WSS --> F
  subgraph Frontal [Servidor frontal · VPS]
    F[Caddy<br/>HTTPS automático] --- TF[Tailscale]
  end
  TF == túnel cifrado WireGuard ==> TP
  subgraph Pesado [Servidor pesado · casa]
    TP[Tailscale] --- D[DERIVA<br/>web, cuentas, salas,<br/>simulación]
    D --- V[(volumen /datos)]
  end
```

Requisitos en cada máquina: **Docker** con el plugin **Compose** (`docker compose version`). En Linux: `curl -fsSL https://get.docker.com | sh`.

---

## A. Todo en un servidor

1. Apunta tu dominio (registro `A`/`AAAA`) a la IP del servidor y abre los puertos **80** y **443**.
2. En el servidor:
   ```bash
   git clone https://github.com/NUXX-G/Deriva-Web-Game.git
   cd Deriva-Web-Game/deploy/todo-en-uno
   cp .env.example .env        # pon tu DOMINIO
   docker compose up -d
   ```
3. Entra en `https://tu-dominio`. Caddy pide el certificado solo la primera vez (tarda unos segundos).

Sin dominio (red local o pruebas): `docker compose up -d deriva` y entra en `http://IP-DEL-SERVIDOR:3000`.

---

## B. Dos servidores unidos por Tailscale

### 0. Tailscale

1. Crea una cuenta gratuita en [tailscale.com](https://tailscale.com).
2. En **Settings → Keys** genera una **Auth key** (marca *Reusable*; si quieres, una etiqueta como `tag:deriva`). Vale la misma para los dos servidores o una para cada uno.
3. Opcional pero recomendado: activa **MagicDNS** en **DNS**.

### 1. Servidor pesado (casa)

No necesita IP pública ni abrir puertos en el router: Tailscale atraviesa el NAT.

```bash
git clone https://github.com/NUXX-G/Deriva-Web-Game.git
cd Deriva-Web-Game/deploy/pesado
cp .env.example .env              # pon TS_AUTHKEY
docker compose up -d
docker compose exec tailscale tailscale ip -4    # anota esta IP (100.x.y.z)
```

Es Linux con Docker (o Windows/macOS con Docker Desktop). El contenedor de Tailscale necesita `/dev/net/tun`; en Docker Desktop ya existe.

### 2. Servidor frontal (VPS)

1. Apunta tu dominio a la IP pública del VPS y abre los puertos **80** y **443**.
2. En el VPS:
   ```bash
   git clone https://github.com/NUXX-G/Deriva-Web-Game.git
   cd Deriva-Web-Game/deploy/frontal
   cp .env.example .env    # DOMINIO, TS_AUTHKEY y PESADO=100.x.y.z (o deriva-pesado con MagicDNS)
   docker compose up -d
   ```
3. Entra en `https://tu-dominio`. El frontal no ejecuta el juego ni guarda datos: si lo pierdes, montas otro en cinco minutos.

### Comprobaciones

```bash
# en el frontal: ¿llega al pesado por Tailscale?
docker compose exec tailscale wget -qO- http://$PESADO:3000/health    # debe responder "ok"
# registros
docker compose logs -f
```

Si el pesado se reinicia, Caddy reintenta durante unos segundos antes de dar error, y los jugadores reconectan solos a su partida.

---

## Actualizar

```bash
docker compose pull && docker compose up -d
```

Si la imagen de `ghcr.io` no está disponible (por ejemplo, el paquete es privado), compila la imagen en el propio servidor desde el repositorio:

```bash
git pull && docker compose up -d --build
```

## Datos y copias de seguridad

Las cuentas, el ELO y el historial están en el volumen `datos` (dentro del contenedor, `/datos/accounts.json`).

```bash
# copia de seguridad
docker compose cp deriva:/datos/accounts.json ./accounts-$(date +%F).json
# restaurar
docker compose cp ./accounts-AAAA-MM-DD.json deriva:/datos/accounts.json && docker compose restart deriva
```

## Variables

| Variable | Dónde | Descripción |
|---|---|---|
| `DOMINIO` | todo en uno, frontal | Dominio público. Caddy saca el certificado HTTPS solo. |
| `PUERTO_DIRECTO` | todo en uno | Puerto para entrar sin Caddy (por defecto 3000). |
| `TS_AUTHKEY` | pesado, frontal | Clave de Tailscale. |
| `TS_NOMBRE` | pesado, frontal | Nombre del equipo en tu tailnet. |
| `TS_EXTRA_ARGS` | pesado, frontal | Opciones extra de `tailscale up` (p. ej. `--advertise-tags=tag:deriva`). |
| `PESADO` | frontal | IP 100.x (o nombre MagicDNS) del servidor pesado. |
