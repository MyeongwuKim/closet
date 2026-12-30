import { previewJobService, type StartPreviewInput } from './preview-job.service.js'
/**
 * 용도:
 * 코디 조회·저장과 AI 추천·이미지 생성 요청을 GraphQL에 연결한다.
 *
 * 요청 흐름:
 * 로그인 계정의 작업이 완료되면 등록된 기기에 완료 알림을 보내되,
 * 알림 전송 실패가 추천 결과에는 영향을 주지 않도록 분리한다.
 */
import type { ClothingCategory } from '@prisma/client'
import type { GraphQLContext } from '../../graphql/context.js'
import { toGraphQLError } from '../../graphql/errors.js'
import { imageService } from '../image/image.service.js'
import { notifyCompletion } from '../push/push.service.js'
import {
  outfitService,
  type CreateOutfitInput,
  type UpdateOutfitInput,
} from './outfit.service.js'
import { outfitRecommendationService } from './outfit-recommendation.service.js'
import { todayOutfitRecommendationService, type TodayOutfitRecommendationInput } from './today-outfit-recommendation.service.js'
import { getThermalRecommendationContext } from './thermal-recommendation.service.js'

export const outfitResolvers = {
  Outfit: {
    plannerOnly: (outfit: { plannerOnly?: boolean | null }) =>
      outfit.plannerOnly ?? false,
    createdAt: (outfit: { createdAt: Date }) => outfit.createdAt.toISOString(),
    updatedAt: (outfit: { updatedAt: Date }) => outfit.updatedAt.toISOString(),
  },
  OutfitGeneration: {
    requestedAt: (generation: { requestedAt: Date }) =>
      generation.requestedAt.toISOString(),
    completedAt: (generation: { completedAt?: Date | null }) =>
      generation.completedAt?.toISOString() ?? null,
  },
  Query: {
    /** 같은 계정의 비슷한 실제 착용일 평균 기온으로 계산한 추천 보정과 근거 revision을 조회한다. */
    thermalRecommendationContext: async (
      _parent: unknown, { date, meanTemperatureC }: { date: string; meanTemperatureC: number }, context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return await getThermalRecommendationContext(viewer.id, date, meanTemperatureC)
      } catch (error) {
        throw toGraphQLError(error, '체감 추천 기준을 불러오지 못했어요.', 'THERMAL_RECOMMENDATION_CONTEXT_FAILED')
      }
    },
    outfitPreviewJob: async (_parent: unknown, { id }: { id: string }, context: GraphQLContext) => {
      try {
        const viewer = await context.getViewer()
        return await previewJobService.get(viewer.id, id)
      } catch (error) {
        throw toGraphQLError(error, 'AI 생성 상태를 불러오지 못했어요.', 'AI_JOB_LOAD_FAILED')
      }
    },
    outfitPreviewJobs: async (_parent: unknown, _args: unknown, context: GraphQLContext) => {
      try {
        const viewer = await context.getViewer()
        return await previewJobService.list(viewer.id)
      } catch (error) {
        throw toGraphQLError(error, 'AI 생성 상태를 불러오지 못했어요.', 'AI_JOB_LOAD_FAILED')
      }
    },
    /** 내 옷 조합의 최신 완료 이미지를 영속 자산에서 조회한다. 알림 확인 여부와 작업 만료는 조회 조건에 넣지 않는다. */
    outfitPreviewForItems: async (_parent: unknown, { selectedItemIds, style }: { selectedItemIds: string[]; style?: string | null }, context: GraphQLContext) => {
      try {
        const viewer = await context.getViewer()
        return await previewJobService.latestForItems(viewer.id, selectedItemIds, style)
      } catch (error) {
        throw toGraphQLError(error, '완성된 AI 룩북을 불러오지 못했어요.', 'OUTFIT_PREVIEW_LOAD_FAILED')
      }
    },
    /** 보고 있는 코디에서 한 벌만 바꿀 후보를 로그인한 계정의 옷장으로 계산한다. */
    outfitReplacements: async (
      _parent: unknown,
      { input, itemIds, targetItemId }: { input: TodayOutfitRecommendationInput; itemIds: string[]; targetItemId: string },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return await todayOutfitRecommendationService.replacements(viewer.id, input, itemIds, targetItemId)
      } catch (error) {
        throw toGraphQLError(error, '교체할 옷을 불러오지 못했어요.', 'OUTFIT_REPLACEMENTS_FAILED')
      }
    },
    /** 로그인한 계정의 현재 코디에서 바로 적용할 수 있는 교체만 최대 세 가지 제안한다. */
    outfitChangeSuggestions: async (
      _parent: unknown,
      { input, itemIds }: { input: TodayOutfitRecommendationInput; itemIds: string[] },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return await todayOutfitRecommendationService.changeSuggestions(viewer.id, input, itemIds)
      } catch (error) {
        throw toGraphQLError(error, '코디 변경 제안을 불러오지 못했어요.', 'OUTFIT_CHANGE_SUGGESTIONS_FAILED')
      }
    },
    todayOutfitRecommendation: async (
      _parent: unknown,
      { input }: { input: TodayOutfitRecommendationInput },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        const recommendation = await todayOutfitRecommendationService.recommend(viewer.id, input)
        if (recommendation.ready) {
          notifyCompletion(viewer.id, 'today-outfit-recommendation')
        }
        return recommendation
      } catch (error) {
        throw toGraphQLError(
          error,
          '오늘의 코디를 불러오지 못했어요.',
          'TODAY_OUTFIT_RECOMMENDATION_FAILED',
        )
      }
    },
    outfitRecommendation: async (
      _parent: unknown,
      {
        input,
      }: {
        input: {
          selectedItemIds: string[]
          targetCategory: ClothingCategory
          mode?: 'items' | 'colors' | null
        }
      },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        const recommendation = await outfitRecommendationService.recommend(viewer.id, input)
        notifyCompletion(viewer.id, 'outfit-recommendation')
        return recommendation
      } catch (error) {
        throw toGraphQLError(
          error,
          '코디 추천을 불러오지 못했어요.',
          'OUTFIT_RECOMMENDATION_FAILED',
        )
      }
    },
    outfits: async (
      _parent: unknown,
      args: { style?: string; wardrobeItemIds?: string[] },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return outfitService.list(viewer.id, args)
      } catch (error) {
        throw toGraphQLError(error, '코디북을 불러오지 못했어요.', 'OUTFIT_LOAD_FAILED')
      }
    },
    outfit: async (
      _parent: unknown,
      { id }: { id: string },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return outfitService.get(viewer.id, id)
      } catch (error) {
        throw toGraphQLError(error, '코디를 불러오지 못했어요.', 'OUTFIT_LOAD_FAILED')
      }
    },
    outfitPreviewAsset: async (
      _parent: unknown,
      { id }: { id: string },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return await imageService.getGeneratedImage(viewer.id, id)
      } catch (error) {
        throw toGraphQLError(
          error,
          'AI 룩북을 불러오지 못했어요.',
          'OUTFIT_PREVIEW_NOT_FOUND',
        )
      }
    },
  },
  Mutation: {
    generateOutfitPreview: async (
      _parent: unknown,
      {
        input,
      }: { input: { selectedItemIds: string[]; style?: string | null } },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return await previewJobService.generateAndWait(viewer.id, input)
      } catch (error) {
        throw toGraphQLError(error, 'AI 룩북 미리보기를 만들지 못했어요.', 'OUTFIT_PREVIEW_GENERATION_FAILED')
      }
    },
    startOutfitPreview: async (_parent: unknown, { input }: { input: StartPreviewInput }, context: GraphQLContext) => {
      try {
        const viewer = await context.getViewer()
        return await previewJobService.start(viewer.id, input)
      } catch (error) {
        throw toGraphQLError(error, 'AI 생성 요청을 저장하지 못했어요.', 'AI_JOB_START_FAILED')
      }
    },
    acknowledgeOutfitPreviewJob: async (_parent: unknown, { id }: { id: string }, context: GraphQLContext) => {
      try {
        const viewer = await context.getViewer()
        return await previewJobService.acknowledge(viewer.id, id)
      } catch (error) {
        throw toGraphQLError(error, 'AI 생성 상태를 확인하지 못했어요.', 'AI_JOB_LOAD_FAILED')
      }
    },
    createOutfit: async (
      _parent: unknown,
      { input }: { input: CreateOutfitInput },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return outfitService.create(viewer.id, input)
      } catch (error) {
        throw toGraphQLError(error, '코디를 저장하지 못했어요.', 'OUTFIT_CREATE_FAILED')
      }
    },
    updateOutfit: async (
      _parent: unknown,
      { id, input }: { id: string; input: UpdateOutfitInput },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        return outfitService.update(viewer.id, id, input)
      } catch (error) {
        throw toGraphQLError(error, '코디를 수정하지 못했어요.', 'OUTFIT_UPDATE_FAILED')
      }
    },
    deleteOutfit: async (
      _parent: unknown,
      { id }: { id: string },
      context: GraphQLContext,
    ) => {
      try {
        const viewer = await context.getViewer()
        await outfitService.remove(viewer.id, id)
        return true
      } catch (error) {
        throw toGraphQLError(error, '코디를 삭제하지 못했어요.', 'OUTFIT_DELETE_FAILED')
      }
    },
  },
}
