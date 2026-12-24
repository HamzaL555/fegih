"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { ErrorState, LoadingState } from "@/components/admin/resource-states";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rewardApi, type RewardConfig } from "@/lib/api/admin";
import { toApiError } from "@/lib/api/error";
import { queryKeys } from "@/lib/query/keys";

type Resource = "question-levels" | "lifelines" | "first-login" | "daily-rewards" | "point-discounts";
type Row = Record<string, unknown>;

const rowsOf = (value: RewardConfig): Row[] =>
  Array.isArray(value) ? value.filter((item): item is Row => typeof item === "object" && item !== null) : [];

const objectOf = (value: RewardConfig): Row =>
  !Array.isArray(value) && typeof value === "object" && value !== null ? value : {};

const str = (value: unknown) => typeof value === "string" ? value : "";
const num = (value: unknown) => typeof value === "number" ? value : 0;
const active = (value: unknown) => value !== false;

function Field({ label, value, onChange, type = "text" }: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
}) {
  return <div className="space-y-1.5">
    <Label>{label}</Label>
    <Input type={type} value={value} onChange={(event) => onChange(event.target.value)} />
  </div>;
}

function ActiveField({ checked, onChange, label = "Aktivdir" }: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label?: string;
}) {
  return <label className="flex items-center gap-2 text-sm">
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-4 w-4" />
    {label}
  </label>;
}

export function RewardConfigEditor({ resource, title, description }: {
  resource: Resource;
  title: string;
  description: string;
}) {
  const client = useQueryClient();
  const query = useQuery({ queryKey: queryKeys.reward(resource), queryFn: () => rewardApi.get(resource) });
  const [values, setValues] = useState<RewardConfig>({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (query.data !== undefined) setValues(query.data);
  }, [query.data]);

  const updateRow = (index: number, key: string, value: string | number | boolean) => {
    setValues((current) => {
      const next = [...rowsOf(current)];
      next[index] = { ...next[index], [key]: value };
      return next;
    });
    setSaved(false);
  };

  const updateSetting = (key: string, value: string | number) => {
    setValues((current) => ({ ...objectOf(current), [key]: value }));
    setSaved(false);
  };

  const mutation = useMutation({
    mutationFn: () => {
      const list = rowsOf(values);
      if (resource === "question-levels") {
        return rewardApi.update(resource, { levels: list.map((item) => ({
          id: str(item.id), name: str(item.name), defaultPoints: num(item.defaultPoints), isActive: active(item.isActive)
        })) });
      }
      if (resource === "lifelines") {
        return rewardApi.update(resource, { lifelines: list.map((item) => ({
          id: str(item.id), name: str(item.name), cost: num(item.cost), isEnabled: active(item.isEnabled)
        })) });
      }
      if (resource === "daily-rewards") {
        return rewardApi.update(resource, { rewards: list.map((item) => ({
          id: str(item.id), name: str(item.name), amount: num(item.amount), isActive: active(item.isActive)
        })) });
      }
      if (resource === "point-discounts") {
        return rewardApi.update(resource, list.map((item) => ({
          points: num(item.points),
          discountPercent: num(item.discountPercent),
          minOrderAmount: num(item.minOrderAmount),
          isActive: active(item.isActive)
        })));
      }
      const setting = objectOf(values);
      return rewardApi.update(resource, {
        points: num(setting.points),
        lifelineType: str(setting.lifelineType) || "FIFTY_FIFTY",
        lifelineQuantity: num(setting.lifelineQuantity)
      });
    },
    onSuccess: () => {
      setSaved(true);
      void client.invalidateQueries({ queryKey: queryKeys.reward(resource) });
    }
  });

  const list = rowsOf(values);
  const setting = objectOf(values);

  return <Card>
    <CardHeader>
      <CardTitle>{title}</CardTitle>
      <CardDescription>{description}</CardDescription>
    </CardHeader>
    <CardContent className="space-y-5">
      {query.isPending ? <LoadingState label="Məlumat yüklənir…" /> : null}
      {query.isError ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : null}

      {query.isSuccess ? <>
        {resource === "question-levels" ? <div className="space-y-4">
          {list.map((item, index) => <div key={str(item.id)} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <div className="sm:col-span-2 flex items-center justify-between">
              <div className="font-medium">{str(item.code)} · {str(item.name)}</div>
              <span className="text-xs text-muted-foreground">Səviyyə {num(item.difficulty)}</span>
            </div>
            <Field label="Səviyyənin adı" value={str(item.name)} onChange={(v) => updateRow(index, "name", v)} />
            <Field label="Mükafat xalı" type="number" value={num(item.defaultPoints)} onChange={(v) => updateRow(index, "defaultPoints", Number(v))} />
            <ActiveField checked={active(item.isActive)} onChange={(v) => updateRow(index, "isActive", v)} />
          </div>)}
        </div> : null}

        {resource === "lifelines" ? <div className="space-y-4">
          {list.map((item, index) => <div key={str(item.id)} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <div className="sm:col-span-2 font-medium">{str(item.type)}</div>
            <Field label="Köməyin adı" value={str(item.name)} onChange={(v) => updateRow(index, "name", v)} />
            <Field label="İstifadə xərci (xal)" type="number" value={num(item.cost)} onChange={(v) => updateRow(index, "cost", Number(v))} />
            <ActiveField label="İstifadəyə açıqdır" checked={active(item.isEnabled)} onChange={(v) => updateRow(index, "isEnabled", v)} />
          </div>)}
        </div> : null}

        {resource === "first-login" ? <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Veriləcək xal" type="number" value={num(setting.points)} onChange={(v) => updateSetting("points", Number(v))} />
          <Field label="Kömək sayı" type="number" value={num(setting.lifelineQuantity)} onChange={(v) => updateSetting("lifelineQuantity", Number(v))} />
          <div className="space-y-1.5">
            <Label>Kömək növü</Label>
            <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={str(setting.lifelineType) || "FIFTY_FIFTY"} onChange={(event) => updateSetting("lifelineType", event.target.value)}>
              <option value="FIFTY_FIFTY">50/50</option>
              <option value="SECOND_CHANCE">İkinci şans</option>
              <option value="HINT">İpucu</option>
              <option value="SKIP">Sualı keç</option>
              <option value="EXTRA_TIME">Əlavə vaxt</option>
            </select>
          </div>
        </div> : null}

        {resource === "daily-rewards" ? <div className="space-y-4">
          {list.map((item, index) => <div key={str(item.id)} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <div className="sm:col-span-2 font-medium">{str(item.code)} · {str(item.name)}</div>
            <Field label="Mükafatın adı" value={str(item.name)} onChange={(v) => updateRow(index, "name", v)} />
            <Field label="Veriləcək xal" type="number" value={num(item.amount)} onChange={(v) => updateRow(index, "amount", Number(v))} />
            <ActiveField checked={active(item.isActive)} onChange={(v) => updateRow(index, "isActive", v)} />
          </div>)}
        </div> : null}

        {resource === "point-discounts" ? <div className="space-y-4">
          {list.map((item, index) => <div key={index} className="grid gap-3 rounded-lg border p-4 sm:grid-cols-2">
            <Field label="Tələb olunan xal" type="number" value={num(item.points)} onChange={(v) => updateRow(index, "points", Number(v))} />
            <Field label="Endirim faizi (%)" type="number" value={num(item.discountPercent)} onChange={(v) => updateRow(index, "discountPercent", Number(v))} />
            <Field label="Minimum sifariş məbləği" type="number" value={num(item.minOrderAmount)} onChange={(v) => updateRow(index, "minOrderAmount", Number(v))} />
            <ActiveField checked={active(item.isActive)} onChange={(v) => updateRow(index, "isActive", v)} />
          </div>)}
        </div> : null}

        {mutation.isError ? <Alert variant="error">{toApiError(mutation.error).message}</Alert> : null}
        {saved || mutation.isSuccess ? <Alert variant="success">Konfiqurasiya yeniləndi.</Alert> : null}
        <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
          {mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Yadda saxla
        </Button>
      </> : null}
    </CardContent>
  </Card>;
}
