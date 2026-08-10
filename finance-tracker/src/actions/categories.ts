"use server";

import { db } from "@/lib/db";
import { CategoryKind } from "@/generated/prisma/enums";
import { revalidatePath } from "next/cache";

export async function listCategoriesTree() {
  const categories = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
  const parents = categories.filter((c) => !c.parentId);
  return parents.map((p) => ({
    ...p,
    children: categories.filter((c) => c.parentId === p.id),
  }));
}

export async function listCategoriesFlat() {
  return db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] });
}

export async function createCategory(input: { name: string; kind: CategoryKind; parentId?: string | null; icon?: string; color?: string }) {
  const category = await db.category.create({
    data: {
      name: input.name.trim(),
      kind: input.kind,
      parentId: input.parentId ?? null,
      icon: input.icon ?? null,
      color: input.color ?? null,
    },
  });
  revalidatePath("/settings");
  return category;
}

export async function updateCategory(input: { id: string; name?: string; icon?: string; color?: string }) {
  const category = await db.category.update({
    where: { id: input.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
    },
  });
  revalidatePath("/settings");
  return category;
}

export async function deleteCategory(id: string) {
  await db.category.delete({ where: { id } });
  revalidatePath("/settings");
}
