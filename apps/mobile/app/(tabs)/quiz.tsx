
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppScreen, ScreenSection } from '@/components/AppScreen';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ListRow } from '@/components/ListRow';
import { RemoteState } from '@/components/RemoteState';
import { questionsApi, quizApi } from '@/api';
import { useRemoteQuery } from '@/hooks/useRemoteQuery';
import { useTheme } from '@/providers/ThemeProvider';
import { useAuthStore } from '@/store/authStore';
import type { AnswerResult, EntityId, Question, QuizGame } from '@/types/domain';

type LifelineType = 'FIFTY_FIFTY' | 'SECOND_CHANCE' | 'SKIP' | 'EXTRA_TIME' | 'HINT';

const points = (value: number | undefined) =>
  new Intl.NumberFormat('az-AZ').format(value ?? 0);

interface LifelineEffect {
  type?: LifelineType;
  eliminatedAnswerIds?: EntityId[];
  hint?: string;
  extraSeconds?: number;
  armedForQuestionId?: EntityId;
}

const LIFELINE_LABELS: Record<LifelineType, string> = {
  FIFTY_FIFTY: 'quiz.lifeline5050',
  SECOND_CHANCE: 'quiz.lifelineSecondChance',
  SKIP: 'quiz.lifelineSkip',
  EXTRA_TIME: 'quiz.lifelineExtraTime',
  HINT: 'quiz.lifelineHint',
};

function currentQuestion(game: QuizGame | null): Question | undefined {
  return game?.currentQuestion ?? game?.question;
}

function sessionId(game: QuizGame | null): EntityId | undefined {
  return game?.id;
}

export default function QuizScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const authStatus = useAuthStore((state) => state.status);
  const isSignedIn = authStatus === 'authenticated';

  const [game, setGame] = useState<QuizGame | null>(null);
  const [lastSessionId, setLastSessionId] = useState<EntityId>();
  const [selectedAnswerId, setSelectedAnswerId] = useState<EntityId>();
  const [answerResult, setAnswerResult] = useState<AnswerResult>();
  const [lifelineEffect, setLifelineEffect] = useState<LifelineEffect>();
  const [formError, setFormError] = useState<unknown>();
  const [actionError, setActionError] = useState<unknown>();
  const [gameOver, setGameOver] = useState(false);
  const [scoreAtEnd, setScoreAtEnd] = useState(0);
  const [levelAtEnd, setLevelAtEnd] = useState(1);
  const [won, setWon] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>();

  const questionsQuery = useRemoteQuery({
    queryKey: ['questions', 'quiz-bank'],
    queryFn: () => questionsApi.list({ page: 1, limit: 1 }),
    enabled: isSignedIn,
  });

  const question = currentQuestion(game);

  // Hər sual üçün vaxt sayğacı.
  useEffect(() => {
    const limit = question?.timeLimitSeconds;

    if (!limit || answerResult || gameOver) {
      setSecondsLeft(undefined);
      return;
    }

    setSecondsLeft(limit);

    const timer = setInterval(() => {
      setSecondsLeft((current) => {
        if (current === undefined) return undefined;

        if (current <= 1) {
          clearInterval(timer);
          return 0;
        }

        return current - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [question?.id, question?.timeLimitSeconds, answerResult, gameOver]);

  const startMutation = useMutation({
    mutationFn: (excludeSessionId?: EntityId) =>
      quizApi.start(excludeSessionId ? { excludeSessionId } : {}),

    onSuccess: (nextGame) => {
      setGame(nextGame);
      setLastSessionId(nextGame.id);
      setSelectedAnswerId(undefined);
      setAnswerResult(undefined);
      setLifelineEffect(undefined);
      setFormError(undefined);
      setActionError(undefined);
      setGameOver(false);
      setWon(false);
      setScoreAtEnd(0);
      setLevelAtEnd(1);

      void Haptics.notificationAsync(
        Haptics.NotificationFeedbackType.Success
      );
    },

    onError: setFormError,
  });

  const answerMutation = useMutation({
    mutationFn: (answerId: EntityId) => {
      const id = sessionId(game);
      const current = currentQuestion(game);

      if (!id) throw new Error(t('quiz.noActiveGame'));
      if (!current?.id) {
        throw new Error('Cari sualın ID-si tapılmadı');
      }

      return quizApi.answer(id, {
        questionId: current.id,
        answerId,
      });
    },

    onSuccess: (result) => {
      setGame((current) => current && result.livesRemaining !== undefined ? { ...current, livesRemaining: result.livesRemaining } : current);
      setAnswerResult(result);
      setLifelineEffect(undefined);
      setActionError(undefined);

      if (result.gameOver) {
        setGameOver(true);
        setWon(!!result.completedRun);
        setScoreAtEnd(result.totalPoints ?? 0);
        setLevelAtEnd(result.level ?? game?.level ?? 1);
      }

      void queryClient.invalidateQueries({
        queryKey: ['users', 'me'],
      });

      void Haptics.notificationAsync(
        result.correct
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Error
      );
    },

    onError: setActionError,
  });

  // Düzgün cavabdan sonra 1 saniyə gözlə və növbəti sualı aç.
  useEffect(() => {
    if (!answerResult || answerResult.gameOver) return;

    const next =
      answerResult.nextQuestion ??
      answerResult.game?.currentQuestion ??
      answerResult.game?.question;

    if (!next) return;

    const timer = setTimeout(() => {
      setGame((current) => {
        if (!current) {
          return {
            ...(answerResult.game as QuizGame),
            currentQuestion: next,
            question: next,
          };
        }

        return {
          ...current,
          ...(answerResult.game ?? {}),
          currentQuestion: next,
          question: next,
        };
      });

      setAnswerResult(undefined);
      setSelectedAnswerId(undefined);
      setLifelineEffect(undefined);
      setActionError(undefined);
    }, 1000);

    return () => clearTimeout(timer);
  }, [answerResult]);

  const finishMutation = useMutation({
    mutationFn: () => {
      const id = sessionId(game);
      if (!id) throw new Error(t('quiz.noActiveGame'));
      return quizApi.finish(id);
    },

    onSuccess: (finishedGame) => {
      setGame((current) =>
        current ? { ...current, ...finishedGame } : finishedGame
      );

      setAnswerResult(undefined);

      void queryClient.invalidateQueries({
        queryKey: ['users', 'me'],
      });
    },

    onError: setActionError,
  });

  const lifelineMutation = useMutation({
    mutationFn: (type: LifelineType) => {
      const id = sessionId(game);
      if (!id) throw new Error(t('quiz.noActiveGame'));
      return quizApi.useLifeline(id, { type });
    },

    onSuccess: (result) => {
      setGame((current) =>
        current ? { ...current, ...result } : (result as QuizGame)
      );

      setAnswerResult(undefined);
      setSelectedAnswerId(undefined);
      setLifelineEffect(result as LifelineEffect);
      setActionError(undefined);

      if (result.extraSeconds) {
        setSecondsLeft(
          (current) => (current ?? 0) + result.extraSeconds!
        );
      }

      if (result.status !== 'IN_PROGRESS') {
        setGameOver(true);
        setScoreAtEnd(0);
        setLevelAtEnd(game?.level ?? 1);
      }
    },

    onError: setActionError,
  });

  const id = sessionId(game);
  const hasStarted = !!game;

  const canShowNext =
    !gameOver &&
    (!!answerResult?.nextQuestion ||
      !!answerResult?.game?.currentQuestion ||
      !!answerResult?.game?.question);

  const start = useCallback(() => {
    setFormError(undefined);
    setActionError(undefined);
    startMutation.mutate(gameOver ? lastSessionId : undefined);
  }, [gameOver, lastSessionId, startMutation]);

  const submitAnswer = useCallback(() => {
    setActionError(undefined);

    if (!selectedAnswerId) {
      setActionError(new Error(t('quiz.selectAnswer')));
      return;
    }

    answerMutation.mutate(selectedAnswerId);
  }, [answerMutation, selectedAnswerId, t]);

  // Vaxt bitəndə sualı ötür.
  useEffect(() => {
    if (secondsLeft !== 0 || answerResult || !question || gameOver) {
      return;
    }

    const current = sessionId(game);
    if (!current) return;

    setActionError(new Error(t('quiz.timeUp')));

    void quizApi
      .answer(current, {
        questionId: question.id,
        answerId: null,
        skipped: true,
      })
      .then((result) => {
        setAnswerResult(result);

        if (result.gameOver) {
          setGameOver(true);
          setWon(!!result.completedRun);
          setScoreAtEnd(result.totalPoints ?? 0);
          setLevelAtEnd(result.level ?? game?.level ?? 1);
        }

        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Error
        );
      })
      .catch(setActionError);
  }, [secondsLeft, answerResult, game, question, t, gameOver]);

  if (!isSignedIn) {
    return (
      <AppScreen title={t('quiz.title')} subtitle={t('quiz.subtitle')}>
        <Card>
          <AppText variant="subtitle">
            {t('auth.signInRequired')}
          </AppText>

          <Button
            label={t('common.signIn')}
            onPress={() =>
              setFormError(new Error(t('auth.signInRequired')))
            }
          />
        </Card>

        {formError ? (
          <ErrorBanner
            error={formError}
            onDismiss={() => setFormError(undefined)}
          />
        ) : null}
      </AppScreen>
    );
  }

  const eliminated = new Set(
    lifelineEffect?.eliminatedAnswerIds ?? []
  );

  const perLevel = game?.questionsPerLevel ?? 10;
  const levelCorrect = answerResult?.levelAdvanced
    ? perLevel
    : game?.levelCorrect ?? 0;

  const clearedLevels = Math.max(0, (game?.level ?? 1) - 1);

  return (
    <AppScreen title={t('quiz.title')} subtitle={t('quiz.subtitle')}>
      <RemoteState
        isLoading={questionsQuery.isPending}
        isError={questionsQuery.isError}
        error={questionsQuery.error}
        isEmpty={questionsQuery.data?.data.length === 0}
        onRetry={() => void questionsQuery.refetch()}
        loadingLabel={t('quiz.loadingGame')}
        emptyTitle={t('quiz.noQuiz')}
        emptyDescription={t('quiz.questionUnavailable')}
      >
        {!hasStarted ? (
          <Card>
            <AppText
              variant="title"
              color={colors.primary}
              style={styles.gameTitle}
            >
              {t('quiz.sualCavab')}
            </AppText>

            <AppText color={colors.textMuted} style={styles.body}>
              {t('quiz.sualCavabSubtitle')}
            </AppText>

            <View style={styles.rules}>
              {[
                '🎯 Oyun 15 səviyyədən ibarətdir. Hər səviyyədə 10 sual var.',
                '⭐ Hər düzgün cavab cari səviyyənin nömrəsi qədər xal qazandırır.',
                '❤️ İlk səhvdə bir həyat itirirsən, topladığın xallar qalır.',
                '⛔ İkinci səhvdə oyun bitir və topladığın xalların 50%-i hesabına yazılır.',
                '🏆 Bütün 15 səviyyəni tamamlasan, topladığın xalların 100%-ni qazanırsan.',
                '🛡️ İkinci şans köməyi səhv cavabın cəzasından qoruyur.',
                '⏭️ Sualı ötürmək də səhv cavab sayılır.',
                '💎 Maksimum mümkün mükafat 1200 xaldır.',
              ].map((rule) => (
                <AppText key={rule} color={colors.textMuted} style={styles.ruleText}>
                  {rule}
                </AppText>
              ))}
            </View>

            {formError ? (
              <ErrorBanner
                error={formError}
                onDismiss={() => setFormError(undefined)}
              />
            ) : null}

            <Button
              label={t('quiz.start')}
              onPress={start}
              loading={startMutation.isPending}
            />
          </Card>
        ) : (
          <View>
            {!question || gameOver ? (
              <Card>
                <AppText
                  variant="title"
                  color={
                    won
                      ? colors.success
                      : gameOver
                        ? colors.danger
                        : colors.text
                  }
                >
                  {won
                    ? t('quiz.completedRun')
                    : gameOver
                      ? t('quiz.runOver')
                      : t('quiz.gameFinished')}
                </AppText>

                <AppText
                  color={colors.textMuted}
                  style={styles.resultText}
                >
                  {won
                    ? t('quiz.completedRunHint')
                    : gameOver
                      ? t('quiz.runOverHint')
                      : t('quiz.finishedHint')}
                </AppText>

                <AppText
                  variant="title"
                  color={colors.primary}
                  style={styles.score}
                >
                  {t('quiz.score')}: {points(scoreAtEnd)} /{' '}
                  {points(game?.maxScore ?? 1200)}
                </AppText>

                <AppText color={colors.textMuted}>
                  {t('quiz.reachedLevel')}: {levelAtEnd} /{' '}
                  {game?.maxLevels ?? 15}
                </AppText>

                {game?.correctAnswers !== undefined ? (
                  <AppText color={colors.textMuted}>
                    {t('quiz.correctCount')}: {game.correctAnswers}
                  </AppText>
                ) : null}

                <Button
                  label={t('quiz.playAgain')}
                  onPress={start}
                  variant="secondary"
                  loading={startMutation.isPending}
                  style={styles.action}
                />
              </Card>
            ) : (
              <Card>
                <View style={styles.scoreHeader}>
                  <View>
                    <AppText
                      variant="caption"
                      color={colors.textMuted}
                    >
                      {t('quiz.score')}
                    </AppText>

                    <AppText variant="title" color={colors.primary}>
                      {points(game?.score ?? 0)}
                    </AppText>
                    <AppText color={colors.danger}>❤️ {game?.livesRemaining ?? 2}
                    </AppText>
                  </View>

                  <View style={styles.levelHeader}>
                    <AppText
                      variant="caption"
                      color={colors.textMuted}
                    >
                      {t('quiz.level')}
                    </AppText>

                    <AppText variant="title" color={colors.primary}>
                      {game?.level ?? 1}
                    </AppText>
                  </View>
                </View>

                {game?.levelName ? (
                  <AppText
                    variant="caption"
                    color={colors.textMuted}
                    // style={styles.levelName}
                  >
                    {t('quiz.levelName', {
                      level: game.level,
                      name: game.levelName,
                    })}
                  </AppText>
                ) : null}

                <View style={styles.pips}>
                  {Array.from({ length: perLevel }, (_, index) => {
                    const done = index < levelCorrect;

                    return (
                      <View
                        key={index}
                        style={[
                          styles.pip,
                          {
                            backgroundColor: done
                              ? colors.success
                              : colors.surfaceElevated,
                            borderColor: done
                              ? colors.success
                              : colors.border,
                          },
                        ]}
                      />
                    );
                  })}
                </View>

                <AppText variant="caption" color={colors.textMuted}>
                  {t('quiz.levelProgress', {
                    correct: levelCorrect,
                    total: perLevel,
                    points:
                      game?.levelPointsPerAnswer ?? game?.level ?? 1,
                  })}
                </AppText>

                <View style={styles.ladder}>
                  {(game?.levelLadder ?? []).filter((rung) => rung.level === (game?.level ?? 1)).map((rung) => {
                    const done = rung.level <= clearedLevels;
                    const current = rung.level === (game?.level ?? 1);

                    return (
                      <View
                        key={rung.level}
                        style={[
                          styles.rung,
                          {
                            backgroundColor: current
                              ? colors.primary
                              : done
                                ? colors.surfaceElevated
                                : 'transparent',
                            borderColor: current
                              ? colors.primary
                              : colors.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="caption"
                          color={
                            current
                              ? colors.primaryContrast
                              : colors.textMuted
                          }
                        >
                          {rung.level}
                        </AppText>

                        <AppText
                          variant="label"
                          color={
                            current
                              ? colors.primaryContrast
                              : done
                                ? colors.success
                                : colors.text
                          }
                        >
                          {points(rung.maxPoints)}
                        </AppText>
                      </View>
                    );
                  })}
                </View>

                <View style={styles.questionHeader}>
                  <AppText variant="label" color={colors.primary}>
                    {t('quiz.questionOf', {
                      current: game?.questionNumber ?? 1,
                      total: game?.totalQuestions ?? 150,
                    })}
                  </AppText>

                  {secondsLeft !== undefined ? (
                    <AppText
                      variant="label"
                      color={
                        secondsLeft <= 5
                          ? colors.danger
                          : colors.textMuted
                      }
                    >
                      ⏱ {secondsLeft}s
                    </AppText>
                  ) : null}
                </View>

                <AppText variant="title" style={styles.prompt}>
                  {question.prompt}
                </AppText>

                {lifelineEffect?.hint ? (
                  <View
                    style={[
                      styles.hint,
                      { backgroundColor: colors.surfaceElevated },
                    ]}
                  >
                    <AppText
                      variant="label"
                      color={colors.secondary}
                    >
                      💡 {t('quiz.lifelineHint')}
                    </AppText>

                    <AppText color={colors.textMuted}>
                      {lifelineEffect.hint}
                    </AppText>
                  </View>
                ) : null}

                <View style={styles.options}>
                  {question.options.map((option) => {
                    const isSelected =
                      selectedAnswerId === option.id;

                    const isEliminated = eliminated.has(option.id);
                    const isCorrectAnswer =
                      answerResult?.correctAnswerId === option.id;

                    const showCorrect =
                      !!answerResult && isCorrectAnswer;

                    return (
                      <ListRow
                        key={option.id}
                        onPress={() => {
                          if (
                            !answerResult &&
                            !answerMutation.isPending &&
                            !isEliminated
                          ) {
                            setSelectedAnswerId(option.id);
                          }
                        }}
                        style={[
                          isSelected
                            ? { borderColor: colors.primary }
                            : undefined,
                          isEliminated ? styles.eliminated : undefined,
                          showCorrect
                            ? { borderColor: colors.success }
                            : undefined,
                        ]}
                      >
                        <AppText
                          color={
                            showCorrect
                              ? colors.success
                              : isEliminated
                                ? colors.textMuted
                                : isSelected
                                  ? colors.primary
                                  : colors.text
                          }
                        >
                          {isEliminated ? '✕ ' : ''}
                          {option.text}
                        </AppText>
                      </ListRow>
                    );
                  })}
                </View>

                {answerResult ? (
                  <View
                    style={[
                      styles.result,
                      { backgroundColor: colors.surfaceElevated },
                    ]}
                  >
                    <AppText
                      variant="label"
                      color={
                        answerResult.correct
                          ? colors.success
                          : colors.danger
                      }
                    >
                      {answerResult.correct
                        ? t('quiz.correct')
                        : answerResult.skipped
                          ? t('quiz.skipped')
                          : t('quiz.incorrect')}
                    </AppText>

                    {answerResult.levelAdvanced ? (
                      <AppText color={colors.success}>
                        {t('quiz.levelCleared', {
                          level: answerResult.nextLevel,
                          points: answerResult.levelPointsPerAnswer,
                        })}
                      </AppText>
                    ) : null}

                    {answerResult.correct &&
                    answerResult.pointsAwarded ? (
                      <AppText color={colors.primary}>
                        +{answerResult.pointsAwarded} {t('quiz.points')}
                      </AppText>
                    ) : null}

                    {answerResult.gameOver &&
                    !answerResult.completedRun ? (
                      <AppText color={colors.danger}>
                        {t('quiz.scoreReset', {
                          lost: points(answerResult.scoreBeforeReset),
                        })}
                      </AppText>
                    ) : null}

                    {answerResult.explanation ? (
                      <AppText color={colors.textMuted}>
                        {answerResult.explanation}
                      </AppText>
                    ) : null}
                  </View>
                ) : null}

                {actionError ? (
                  <ErrorBanner
                    error={actionError}
                    onDismiss={() => setActionError(undefined)}
                  />
                ) : null}

                {answerResult ? (
                  canShowNext ? null : answerResult.gameOver ? null : (
                    <Button
                      label={t('quiz.finish')}
                      onPress={() => finishMutation.mutate()}
                      loading={finishMutation.isPending}
                      style={styles.action}
                    />
                  )
                ) : (
                  <Button
                    label={t('quiz.submitAnswer')}
                    onPress={submitAnswer}
                    loading={answerMutation.isPending}
                    style={styles.action}
                  />
                )}
              </Card>
            )}

            <ScreenSection>
              <AppText
                variant="subtitle"
                style={styles.sectionTitle}
              >
                {t('quiz.lifelines')}
              </AppText>

              <View style={styles.lifelines}>
                {(game?.availableLifelines ?? []).map((type) => (
                  <Button
                    key={type}
                    label={t(
                      LIFELINE_LABELS[type as LifelineType] ??
                        'quiz.lifelines'
                    )}
                    onPress={() =>
                      lifelineMutation.mutate(type as LifelineType)
                    }
                    variant="secondary"
                    loading={lifelineMutation.isPending}
                    style={styles.lifeline}
                    disabled={
                      !!answerResult ||
                      answerMutation.isPending ||
                      gameOver
                    }
                  />
                ))}
              </View>

              {gameOver || !question
                ? null
                : (game?.spentLifelines ?? []).length > 0 ? (
                    <AppText
                      variant="caption"
                      color={colors.textMuted}
                      style={styles.spent}
                    >
                      {t('quiz.spentLifelines')}:{' '}
                      {(game?.spentLifelines ?? [])
                        .map((type) =>
                          t(
                            LIFELINE_LABELS[
                              type as LifelineType
                            ] ?? type
                          )
                        )
                        .join(', ')}
                    </AppText>
                  ) : null}
            </ScreenSection>
          </View>
        )}
      </RemoteState>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  gameTitle: { textAlign: 'center', marginBottom: 6 },
  body: { textAlign: 'center', marginBottom: 12 },
  rules: { gap: 9, marginBottom: 16 },
  ruleText: { lineHeight: 21 },
  scoreHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  levelHeader: { alignItems: 'flex-end' },
  pips: { flexDirection: 'row', gap: 4, marginTop: 12, marginBottom: 6 },
  pip: { flex: 1, height: 6, borderRadius: 3, borderWidth: 1 },
  ladder: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 4,
    marginBottom: 6,
  },
  rung: {
    minWidth: 60,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
  },
  questionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  prompt: { marginVertical: 8 },
  options: { marginBottom: 14, gap: 2 },
  result: { borderRadius: 14, padding: 12, gap: 6 },
  hint: {
    borderRadius: 14,
    padding: 12,
    gap: 4,
    marginBottom: 12,
  },
  eliminated: { opacity: 0.45 },
  action: { marginTop: 6 },
  sectionTitle: { marginBottom: 10 },
  lifelines: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  lifeline: { flexGrow: 1, minWidth: 120 },
  spent: { marginTop: 8 },
  score: { marginVertical: 10 },
  resultText: { marginBottom: 12 },
});
