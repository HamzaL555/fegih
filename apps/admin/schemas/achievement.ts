
import { z } from "zod";

export const achievementSchema = z.object({
  name: z.string().trim().min(2, "Ad ən azı 2 simvoldan ibarət olmalıdır").max(150),
  description: z.string().trim().min(1, "Təsvir tələb olunur").max(2000),
  icon: z.string().trim().max(100).optional(),
  metric: z.string().trim().min(1, "Göstərici tələb olunur"),
  target: z.number().int().min(1, "Hədəf ən azı 1 olmalıdır"),
  lifelineType: z.enum(["FIFTY_FIFTY", "SECOND_CHANCE", "HINT", "SKIP", "EXTRA_TIME"]).optional(),
  lifelineQuantity: z.number().int().min(1).optional(),
  points: z.number().int().min(0).max(100000),
  isActive: z.boolean()
});

export type AchievementFormValues = z.infer<typeof achievementSchema>;
