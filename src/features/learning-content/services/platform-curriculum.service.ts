import { platformCurriculumRepository } from "../repositories/platform-curriculum.repository";

export const platformCurriculumService = {
  listGlobalQuestionsForReview: (input: Parameters<typeof platformCurriculumRepository.listGlobalQuestionsForReview>[0]) =>
    platformCurriculumRepository.listGlobalQuestionsForReview(input),
  isAdministrator: () => platformCurriculumRepository.isAdministrator(),
  importChunk: (input: Parameters<typeof platformCurriculumRepository.importChunk>[0]) =>
    platformCurriculumRepository.importChunk(input),
  transitionContent: (id: string, status: Parameters<typeof platformCurriculumRepository.transitionContent>[1]) =>
    platformCurriculumRepository.transitionContent(id, status),
  transitionQuestion: (id: string, status: Parameters<typeof platformCurriculumRepository.transitionQuestion>[1]) =>
    platformCurriculumRepository.transitionQuestion(id, status),
};
