import { z } from "zod";

export const serviceCategories = [
  "Smartphone",
  "Laptop & PC",
  "AC",
  "Refrigerator",
  "TV",
  "Washing Machine",
  "Electrical",
] as const;

export const serviceSchema = z.object({
  title: z.string().trim().min(5).max(120),

  category: z.enum(serviceCategories),

  description: z.string().trim().min(20).max(3000),

  basePrice: z.coerce.number().positive().max(100000),

  estimatedDuration: z.string().trim().min(2).max(100),

  serviceMode: z.enum([
    "Home Visit",
    "Shop Drop-off",
  ]),

  serviceArea: z.string().trim().min(2).max(150),
});

export const availabilitySchema = z.object({
  isAvailable: z.boolean(),
});

export type ServiceInput = z.infer<typeof serviceSchema>;
