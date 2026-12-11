import {
  getTransacciones,
  getRentabilidadProyectos,
  getCategoriasFinanzas,
  getRepartosSocios,
  getConfigRepartoSocios,
} from "@/app/actions/finanzas";
import { FinanzasDashboard } from "@/components/finanzas/FinanzasDashboard";

export const dynamic = "force-dynamic";

export default async function FinanzasPage() {
  const [transacciones, rentabilidad, categorias, repartos, repartoConfig] =
    await Promise.all([
      getTransacciones(),
      getRentabilidadProyectos(),
      getCategoriasFinanzas(),
      getRepartosSocios(),
      getConfigRepartoSocios(),
    ]);

  return (
    <FinanzasDashboard
      transacciones={transacciones as any}
      rentabilidad={rentabilidad}
      categorias={categorias}
      repartos={repartos}
      repartoConfig={repartoConfig}
    />
  );
}

