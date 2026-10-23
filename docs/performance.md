# Rendimiento del Frontend

## Estrategia de bundle (code splitting)

El build de producción emite **chunks separados por responsabilidad**:

| Chunk | Contenido | Tamaño (gzip) | Carga |
|---|---|---:|---|
| `index.js` | Shell de la app + router + layout | ~42 KB | **Inicial** |
| `react-vendor.js` | React, ReactDOM, React Router | ~58 KB | **Inicial** |
| `utils-vendor.js` | axios, zustand, clsx | ~20 KB | **Inicial** |
| `icons-vendor.js` | lucide-react (sólo iconos usados) | ~6 KB | **Inicial** |
| `realtime-vendor.js` | @microsoft/signalr | ~14 KB | Al autenticar |
| `map-vendor.js` | mapbox-gl + leaflet | ~540 KB | **Solo** al abrir rutas con mapa |
| `map-vendor.css` | Estilos Mapbox | ~6 KB | **Solo** al abrir rutas con mapa |
| `<route>-<hash>.js` | Página individual (14 rutas) | 1-15 KB cada una | **Al navegar a la ruta** |

### Carga inicial típica

- **Login (`/login`)**: `index + react-vendor + utils-vendor + icons-vendor + LoginPage` ≈ **~130 KB gzip**.
- **Dashboard (`/dashboard`)**: añade `realtime-vendor + map-vendor + DashboardPage + MapboxComponent` ≈ **~680 KB gzip** (el mapa es inevitablemente grande).
- **Inventario, Comandos, Settings, Perfiles, Auditoría, Usuarios** (rutas sin mapa): ≈ **~140-160 KB gzip** cada una.

### Lazy loading por ruta

`App.tsx` usa `React.lazy()` + `Suspense` para TODAS las rutas. Rollup emite un chunk por ruta automáticamente. El usuario sólo descarga el JS de las rutas que visita.

## Lighthouse budget

El archivo `lighthouse-budget.json` fija presupuestos de performance que CI valida en cada despliegue.

### Presupuesto global (todas las rutas)

| Métrica | Target |
|---|---|
| Time to Interactive | **≤ 4.5 s** |
| First Contentful Paint | ≤ 1.8 s |
| Largest Contentful Paint | ≤ 2.5 s |
| Cumulative Layout Shift | ≤ 0.1 |
| Total Blocking Time | ≤ 300 ms |
| Script bytes | ≤ 800 KB |
| Total bytes | ≤ 1.5 MB |

### Presupuestos por ruta

| Ruta | Script | Total | TTI |
|---|---:|---:|---:|
| `/login` | 300 KB | 500 KB | 2.5 s |
| `/inventory` | 400 KB | 700 KB | 3.5 s |
| `/dashboard` | 1.3 MB | 1.8 MB | 5.0 s (mapa) |

El Dashboard tiene un presupuesto más laxo porque la carga del mapa es inherente al requisito funcional. Si se migra a MapLibre + tiles propios (ADR-011) o se difiere la carga del mapa a interacción explícita del usuario, el presupuesto se endurecerá.

## Ejecutar Lighthouse localmente

```bash
cd IoT.Front
pnpm run build
npx -y @lhci/cli@latest autorun
```

El reporte muestra qué rutas incumplen el budget y genera un enlace público temporal (puede desactivarse en `lighthouserc.json` cambiando `upload.target` a `filesystem`).

## Integración con CI

Ejemplo para GitHub Actions:

```yaml
- name: Build frontend
  run: pnpm --filter iot-saas-frontend build

- name: Lighthouse CI
  run: npx @lhci/cli@latest autorun
  env:
    LHCI_GITHUB_APP_TOKEN: ${{ secrets.LHCI_GITHUB_APP_TOKEN }}
```

Un fallo del budget rompe el pipeline. Mitigación recomendada antes de relajar un threshold: profiling + flamegraph vía `vite build --mode analyze` con el plugin `rollup-plugin-visualizer`.

## Oportunidades de mejora futuras

- **MapLibre + tiles propios** (ADR-011) elimina los ~540 KB gzip de `map-vendor` al compilar sólo el runtime GL necesario.
- **Preact compat** en lugar de React podría recortar `react-vendor` de 58 KB a ~15 KB gzip, pero complica el ecosistema de hooks.
- **Icon tree-shaking manual**: importar `lucide-react/dist/esm/icons/<nombre>` en vez del barrel puede reducir `icons-vendor` otro ~30%.
- **Partial hydration / islands**: no aplicable a la V1 (todo es SPA interactiva).
