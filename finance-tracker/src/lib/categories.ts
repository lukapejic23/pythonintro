import { db } from "@/lib/db";
import { CategoryKind } from "@/generated/prisma/enums";

export interface DefaultCategoryDef {
  name: string;
  kind: CategoryKind;
  icon: string;
  children: string[];
}

export const DEFAULT_CATEGORIES: DefaultCategoryDef[] = [
  {
    name: "Housing",
    kind: CategoryKind.EXPENSE,
    icon: "home",
    children: ["Rent", "Mortgage", "Electricity", "Gas", "Water", "Internet", "Phone", "Maintenance"],
  },
  {
    name: "Food",
    kind: CategoryKind.EXPENSE,
    icon: "utensils",
    children: ["Groceries", "Restaurants", "Cafés", "Delivery", "Alcohol"],
  },
  {
    name: "Transportation",
    kind: CategoryKind.EXPENSE,
    icon: "car",
    children: ["Public transport", "Taxi", "Fuel", "Parking", "Flights", "Trains", "Car"],
  },
  {
    name: "Shopping",
    kind: CategoryKind.EXPENSE,
    icon: "shopping-bag",
    children: ["Clothing", "Electronics", "Home", "Personal care", "Other"],
  },
  {
    name: "Travel",
    kind: CategoryKind.EXPENSE,
    icon: "plane",
    children: ["Hotels", "Flights", "Activities", "Travel food", "Travel transport"],
  },
  {
    name: "Entertainment",
    kind: CategoryKind.EXPENSE,
    icon: "film",
    children: ["Streaming", "Events", "Nightlife", "Hobbies", "Games"],
  },
  {
    name: "Health",
    kind: CategoryKind.EXPENSE,
    icon: "heart-pulse",
    children: ["Pharmacy", "Doctor", "Dental", "Other"],
  },
  {
    name: "Financial",
    kind: CategoryKind.EXPENSE,
    icon: "landmark",
    children: ["Bank fees", "Card fees", "Interest", "Investments", "Taxes"],
  },
  {
    name: "Income",
    kind: CategoryKind.INCOME,
    icon: "banknote",
    children: ["Salary", "Freelance", "Refund", "Interest", "Other income"],
  },
  {
    name: "Transfers",
    kind: CategoryKind.TRANSFER,
    icon: "arrow-left-right",
    children: ["Account transfer", "Credit card payment", "Cash withdrawal", "Investment transfer"],
  },
];

export async function seedDefaultCategoriesIfNeeded(): Promise<void> {
  const existing = await db.category.count({ where: { isDefault: true } });
  if (existing > 0) return;

  for (const [i, group] of DEFAULT_CATEGORIES.entries()) {
    const parent = await db.category.create({
      data: {
        name: group.name,
        kind: group.kind,
        icon: group.icon,
        isDefault: true,
        sortOrder: i,
      },
    });
    await db.category.createMany({
      data: group.children.map((name, j) => ({
        name,
        kind: group.kind,
        parentId: parent.id,
        isDefault: true,
        sortOrder: j,
      })),
    });
  }
}
