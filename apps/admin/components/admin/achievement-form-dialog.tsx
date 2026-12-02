
"use client";

import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import {
  achievementSchema,
  type AchievementFormValues,
} from "@/schemas/achievement";
import type { Achievement } from "@/types/admin";

const METRICS = [
  ["TOTAL_GAMES", "Ümumi oyun sayı"],
  ["QUIZ_GAMES", "Quiz oyunları"],
  ["FIRST_QUIZ", "İlk quiz"],
  ["CORRECT_ANSWERS", "Düzgün cavablar"],
  ["TOTAL_ANSWERS", "Bütün cavablar"],
  ["STREAK", "Cari ardıcıllıq"],
  ["LONGEST_STREAK", "Ən uzun ardıcıllıq"],
  ["POINTS", "Xallar"],
  ["XP", "Təcrübə xalları"],
] as const;

const LIFELINES = [
  ["FIFTY_FIFTY", "50/50"],
  ["SECOND_CHANCE", "İkinci şans"],
  ["HINT", "İpucu"],
  ["SKIP", "Sualı keç"],
  ["EXTRA_TIME", "Əlavə vaxt"],
] as const;

export function AchievementFormDialog({
  open,
  onOpenChange,
  achievement,
  onSubmit,
  error,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  achievement: Achievement | null;
  onSubmit: (values: AchievementFormValues) => Promise<void>;
  error?: string | null;
}) {
  const form = useForm<AchievementFormValues>({
    resolver: zodResolver(achievementSchema),
    defaultValues: {
      name: "",
      description: "",
      icon: "",
      metric: "TOTAL_GAMES",
      target: 1,
      points: 0,
      isActive: true,
    },
  });

  useEffect(() => {
    if (!open) return;

    form.reset({
      name: achievement?.name || achievement?.title || "",
      description: achievement?.description || "",
      icon: achievement?.icon || "",
      metric: achievement?.condition?.metric || "TOTAL_GAMES",
      target: achievement?.condition?.target ?? 1,
      lifelineType: achievement?.condition?.lifelineType,
      lifelineQuantity: achievement?.condition?.lifelineQuantity,
      points: achievement?.points ?? 0,
      isActive: achievement?.isActive ?? true,
    });
  }, [achievement, form, open]);

  const submit = async (values: AchievementFormValues) => {
    await onSubmit(values);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {achievement ? "Nailiyyəti redaktə et" : "Yeni nailiyyət"}
          </DialogTitle>
          <DialogDescription>
            Nailiyyətin adını, şərtini və xal mükafatını daxil edin.
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-5"
          onSubmit={form.handleSubmit(submit)}
          noValidate
        >
          {error ? <Alert variant="error">{error}</Alert> : null}

          <div className="space-y-2">
            <Label htmlFor="achievement-name">Ad</Label>
            <Input
              id="achievement-name"
              {...form.register("name")}
            />
            {form.formState.errors.name && (
              <p className="text-sm text-destructive">
                {form.formState.errors.name.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="achievement-description">Təsvir</Label>
            <Textarea
              id="achievement-description"
              rows={3}
              {...form.register("description")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="achievement-icon">İkon</Label>
              <Input
                id="achievement-icon"
                placeholder="🏆"
                {...form.register("icon")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="achievement-points">Xal mükafatı</Label>
              <Input
                id="achievement-points"
                type="number"
                min={0}
                {...form.register("points", { valueAsNumber: true })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="achievement-metric">Nailiyyət göstəricisi</Label>
            <select
              id="achievement-metric"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              {...form.register("metric")}
            >
              {METRICS.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="achievement-target">Hədəf</Label>
            <Input
              id="achievement-target"
              type="number"
              min={1}
              {...form.register("target", { valueAsNumber: true })}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="achievement-lifeline">Əlavə can (istəyə bağlı)</Label>
            <select
              id="achievement-lifeline"
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              {...form.register("lifelineType")}
            >
              <option value="">Əlavə can yoxdur</option>
              {LIFELINES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="achievement-lifeline-quantity">
              Əlavə can sayı
            </Label>
            <Input
              id="achievement-lifeline-quantity"
              type="number"
              min={1}
              {...form.register("lifelineQuantity", { valueAsNumber: true })}
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-input"
              {...form.register("isActive")}
            />
            Aktiv
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Ləğv et
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {achievement ? "Yenilə" : "Yarat"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
