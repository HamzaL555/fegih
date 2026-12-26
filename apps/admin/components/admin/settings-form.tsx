
"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/admin/resource-states";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { settingsApi } from "@/lib/api/admin";
import { toApiError } from "@/lib/api/error";
import { queryKeys } from "@/lib/query/keys";

type Settings = {
  maintenanceMode: boolean;
  registrationEnabled: boolean;
  extraTimeSeconds: number;
  storeShippingFee: number;
};

const defaults: Settings = {
  maintenanceMode: false,
  registrationEnabled: true,
  extraTimeSeconds: 15,
  storeShippingFee: 0,
};

export function SettingsForm() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.settings, queryFn: settingsApi.get });
  const [values, setValues] = useState<Settings>(defaults);

  useEffect(() => {
    if (!query.data) return;
    setValues({
      maintenanceMode: query.data.maintenanceMode === true,
      registrationEnabled: query.data.registrationEnabled !== false,
      extraTimeSeconds: Number(query.data.extraTimeSeconds ?? 15),
      storeShippingFee: Number(query.data.storeShippingFee ?? 0),
    });
  }, [query.data]);

  const mutation = useMutation({
    mutationFn: settingsApi.update,
    onSuccess: () => client.invalidateQueries({ queryKey: queryKeys.settings }),
  });

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
  };

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    mutation.mutate(values);
  };

  if (query.isPending) return <LoadingState label="Tənzimləmələr yüklənir…" />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      {mutation.isError && <Alert variant="error">{toApiError(mutation.error).message}</Alert>}
      {mutation.isSuccess && <Alert variant="success">Tənzimləmələr yeniləndi.</Alert>}

      <section className="space-y-4 rounded-lg border border-border p-4">
        <h3 className="font-semibold">Tətbiq vəziyyəti</h3>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Texniki baxış</Label>
            <p className="text-sm text-muted-foreground">Aktiv olduqda istifadəçilər tətbiqdən istifadə edə bilməz.</p>
          </div>
          <input type="checkbox" checked={values.maintenanceMode} onChange={(e) => update("maintenanceMode", e.target.checked)} className="h-5 w-5" />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Yeni qeydiyyat</Label>
            <p className="text-sm text-muted-foreground">Yeni istifadəçilərin qeydiyyatına icazə ver.</p>
          </div>
          <input type="checkbox" checked={values.registrationEnabled} onChange={(e) => update("registrationEnabled", e.target.checked)} className="h-5 w-5" />
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-border p-4">
        <h3 className="font-semibold">Viktorina</h3>
        <div className="space-y-2">
          <Label htmlFor="extraTimeSeconds">Əlavə vaxt (saniyə)</Label>
          <Input id="extraTimeSeconds" type="number" min="1" max="120" step="1" value={values.extraTimeSeconds} onChange={(e) => update("extraTimeSeconds", Number(e.target.value))} required />
          <p className="text-sm text-muted-foreground">Əlavə vaxt köməkçisindən istifadə ediləndə veriləcək saniyə.</p>
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-border p-4">
        <h3 className="font-semibold">Mağaza</h3>
        <div className="space-y-2">
          <Label htmlFor="storeShippingFee">Çatdırılma haqqı (AZN)</Label>
          <Input id="storeShippingFee" type="number" min="0" max="1000" step="0.01" value={values.storeShippingFee} onChange={(e) => update("storeShippingFee", Number(e.target.value))} required />
        </div>
      </section>

      <Button type="submit" disabled={mutation.isPending || values.extraTimeSeconds < 1 || values.extraTimeSeconds > 120 || values.storeShippingFee < 0 || values.storeShippingFee > 1000}>
        {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
        Tənzimləmələri saxla
      </Button>
    </form>
  );
}
