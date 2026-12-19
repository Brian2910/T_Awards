import { Prisma } from "@prisma/client";
import { isFinalOptionsPublished } from "./voting";

export class FinalOptionAdminError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function normalizeFinalOptionText(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function finalOptionTextKey(value: string | null | undefined) {
  return normalizeFinalOptionText(value ?? "").toLocaleLowerCase("es");
}

export function requireFinalOptionText(value: string) {
  const textValue = normalizeFinalOptionText(value);
  if (!textValue) {
    throw new FinalOptionAdminError("El nombre de la opción no puede estar vacío.", 400);
  }
  return textValue;
}

export function assertUniqueTextOption(options: { textValue: string | null }[], textValue: string) {
  if (options.some((option) => finalOptionTextKey(option.textValue) === finalOptionTextKey(textValue))) {
    throw new FinalOptionAdminError("Ya existe una opción con ese nombre en esta categoría.", 409);
  }
}

export function assertUniqueFileOption(options: { fileUrl: string | null }[], fileUrl: string) {
  if (options.some((option) => option.fileUrl === fileUrl)) {
    throw new FinalOptionAdminError("Ese archivo ya fue agregado.", 409);
  }
}

export async function ensureEditablePublishedCategory(tx: Prisma.TransactionClient, categoryId: string) {
  const config = await tx.votingConfig.findUnique({ where: { id: "default" } });
  if (!isFinalOptionsPublished(config ?? { finalOptionsPublishedAt: null })) {
    throw new FinalOptionAdminError("La votación final todavía no está publicada.", 409);
  }

  const category = await tx.category.findUnique({
    where: { id: categoryId },
    select: { id: true, type: true },
  });
  if (!category) {
    throw new FinalOptionAdminError("Categoría inexistente.", 404);
  }

  const voteCount = await tx.finalVote.count({ where: { categoryId } });
  if (voteCount > 0) {
    throw new FinalOptionAdminError(
      "No se puede modificar esta categoría porque ya hay votos registrados.",
      409
    );
  }

  return category;
}
