import React, { useState } from 'react';
import { useDeviceStore } from '../../shared/store/deviceStore';
import { FleetMap } from '../../components/FleetMap';
import { Map, Layers, Radio, Compass, Eye, Filter } from 'lucide-react';
import { PageHeader, Panel, Badge, Button } from '../../shared/ui';

/**
 * Maps — Explorador GIS Global
 * Visualización geográfica integral de todos los activos, gateways y perímetros
 */
export const MapsPage: React.FC = () => {
  const { devices, selectedDeviceId, selectDevice } = useDeviceStore();
  const [layerTraffic, setLayerTraffic] = useState(false);
  const [layerGeofences, setLayerGeofences] = useState(true);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explorador GIS y Mapas"
        subtitle="Monitoreo geográfico global, densidad de activos y cobertura territorial."
        icon={Map}
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={layerGeofences ? 'primary' : 'secondary'}
              onClick={() => setLayerGeofences(!layerGeofences)}
              icon={Layers}
            >
              Geocercas
            </Button>
          </div>
        }
      />

      <Panel padded={false} className="overflow-hidden">
        <div className="relative h-[720px] w-full bg-[var(--iot-surface-secondary)]">
          <FleetMap
            devices={devices}
            selectedDeviceId={selectedDeviceId}
            onSelectDevice={selectDevice}
          />
        </div>
      </Panel>
    </div>
  );
};
