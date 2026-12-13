import { prisma } from "./prisma";

export type FinalResultsCategoryType = "TEXT" | "TEXT3" | "PHOTO" | "AUDIO";

export interface FinalResultsOption {
  id: string;
  textValue: string | null;
  fileUrl: string | null;
  sortOrder: number;
  votes: number;
  percentage: number;
}

export interface FinalResultsVote {
  id: string;
  createdAt: string;
  user: { id: string; name: string; image: string | null };
  selectedOptionId: string | null;
  selectedText: string | null;
  choiceText: string | null;
  choiceFileUrl: string | null;
  choiceLabel: string | null;
  optionVotes: number;
}

export interface FinalResultsCategory {
  id: string;
  name: string;
  description: string | null;
  type: FinalResultsCategoryType;
  totalVotes: number;
  options: FinalResultsOption[];
  votes: FinalResultsVote[];
}

// Resultados calculados 100% a partir de FinalVote / FinalVoteOption.
// No se usan votos preliminares ni se persisten resultados derivados.
// Las opciones del snapshot siempre se incluyen, aunque tengan 0 votos.
export async function getFinalResults(): Promise<FinalResultsCategory[]> {
  const categories = await prisma.category.findMany({
    orderBy: { order: "asc" },
    include: {
      finalVoteOptions: { orderBy: { sortOrder: "asc" } },
      finalVotes: {
        orderBy: { createdAt: "asc" },
        include: {
          user: { select: { id: true, name: true, image: true } },
          selectedOption: { select: { id: true, textValue: true, fileUrl: true } },
        },
      },
    },
  });

  return categories.map((category) => {
    const isText = category.type === "TEXT" || category.type === "TEXT3";
    const totalVotes = category.finalVotes.length;

    // En categorías de texto la elección final se guarda en selectedText;
    // en foto/audio se guarda en selectedOptionId.
    const countByOptionId = new Map<string, number>();
    const countByText = new Map<string, number>();

    for (const vote of category.finalVotes) {
      if (vote.selectedOptionId) {
        countByOptionId.set(
          vote.selectedOptionId,
          (countByOptionId.get(vote.selectedOptionId) ?? 0) + 1
        );
      } else if (vote.selectedText) {
        const key = vote.selectedText.trim();
        countByText.set(key, (countByText.get(key) ?? 0) + 1);
      }
    }

    const options: FinalResultsOption[] = category.finalVoteOptions.map((option) => {
      const votes = isText
        ? option.textValue
          ? countByText.get(option.textValue.trim()) ?? 0
          : 0
        : countByOptionId.get(option.id) ?? 0;

      return {
        id: option.id,
        textValue: option.textValue,
        fileUrl: option.fileUrl,
        sortOrder: option.sortOrder,
        votes,
        percentage: totalVotes > 0 ? Math.round((votes / totalVotes) * 1000) / 10 : 0,
      };
    });

    const votesById = new Map(options.map((option) => [option.id, option.votes]));
    const indexById = new Map(category.finalVoteOptions.map((option, index) => [option.id, index]));
    const textOptionByValue = new Map(
      category.finalVoteOptions
        .filter((option) => option.textValue != null)
        .map((option) => [option.textValue!.trim(), option] as const)
    );

    const votes: FinalResultsVote[] = category.finalVotes.map((vote) => {
      const matchedTextOption = vote.selectedText
        ? textOptionByValue.get(vote.selectedText.trim()) ?? null
        : null;
      // selectedOption viene de la relación (foto/audio). Para texto resolvemos
      // la opción del snapshot por su valor.
      const option = vote.selectedOption ?? matchedTextOption;
      const choiceText = isText ? vote.selectedText ?? option?.textValue ?? null : option?.textValue ?? null;
      const index = option ? indexById.get(option.id) : undefined;

      let choiceLabel: string | null;
      if (isText) {
        choiceLabel = choiceText;
      } else if (option) {
        choiceLabel = `Opción ${typeof index === "number" ? index + 1 : ""}`.trim();
      } else {
        choiceLabel = null;
      }

      return {
        id: vote.id,
        createdAt: vote.createdAt.toISOString(),
        user: vote.user,
        selectedOptionId: vote.selectedOptionId,
        selectedText: vote.selectedText,
        choiceText,
        choiceFileUrl: option?.fileUrl ?? null,
        choiceLabel,
        optionVotes: option ? votesById.get(option.id) ?? 0 : 0,
      };
    });

    return {
      id: category.id,
      name: category.name,
      description: category.description,
      type: category.type,
      totalVotes,
      options,
      votes,
    };
  });
}
