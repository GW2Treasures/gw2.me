'use client';

import { Button } from '@gw2treasures/ui/components/Form/Button';
import { CopyButton } from '@gw2treasures/ui/components/Form/Buttons/CopyButton';
import { Headline } from '@gw2treasures/ui/components/Headline/Headline';
import { List } from '@gw2treasures/ui/components/Layout/List';
import { useSearchParams } from 'next/navigation';
import { type FC, Fragment, type ReactNode, startTransition, Suspense, useEffect, useRef, useState } from 'react';
import styles from './guide.module.css';
import { createPrompt, getQuestionState, getSteps, groupParts, type GuideStep, type QuestionId, questions } from './questions';

interface GuideProps {
  steps: GuideStep<ReactNode>[],
}

export const Guide: FC<GuideProps> = (props) => {
  // `useSearchParams` requires a Suspense boundary if the page is prerendered
  return (
    <Suspense fallback={<GuideContent {...props} params={new URLSearchParams()}/>}>
      <GuideWithSearchParams {...props}/>
    </Suspense>
  );
};

const GuideWithSearchParams: FC<GuideProps> = (props) => {
  return <GuideContent {...props} params={useSearchParams()}/>;
};

interface GuideContentProps extends GuideProps {
  params: Pick<URLSearchParams, 'get'>,
}

const GuideContent: FC<GuideContentProps> = ({ steps, params }) => {
  const { answers, visible, complete } = getQuestionState(params);
  const hasAnswers = Object.keys(answers).length > 0;

  // answered questions are collapsed, unless the user wants to change the answer
  const [editing, setEditing] = useState<QuestionId>();

  // the clicked button is removed when a question collapses or expands, so the focus has to be moved
  const questionsRef = useRef<HTMLDivElement>(null);
  const moveFocusFrom = useRef<QuestionId>(undefined);

  useEffect(() => {
    if(moveFocusFrom.current) {
      const target = questionsRef.current?.querySelector<HTMLElement>('fieldset')
        ?? questionsRef.current?.querySelector<HTMLElement>(`[data-question="${moveFocusFrom.current}"]`);

      target?.focus({ preventScroll: true });
      moveFocusFrom.current = undefined;
    }
  }, [params, editing]);

  const handleEdit = (id: QuestionId) => {
    moveFocusFrom.current = id;
    setEditing(id);
  };

  // answers are stored in the URL, so the result can be shared and survives a reload
  const handleAnswer = (id: QuestionId, value: string) => {
    const search = new URLSearchParams({ ...answers, [id]: value });
    moveFocusFrom.current = id;

    // Next.js updates the search params in a transition, collapse the question at the same time
    startTransition(() => {
      setEditing(undefined);
      window.history.replaceState(null, '', `?${search}`);
    });
  };

  const handleStartOver = () => {
    moveFocusFrom.current = questions[0].id;

    startTransition(() => {
      setEditing(undefined);
      window.history.replaceState(null, '', window.location.pathname);
    });
  };

  return (
    <>
      <Headline id="your-app" actions={hasAnswers && <Button appearance="tertiary" onClick={handleStartOver}>Start over</Button>}>Your app</Headline>

      <div className={styles.questions} ref={questionsRef}>
        {visible.map(({ id, label, options }) => {
          const answer = options.find(({ value }) => value === answers[id]);

          if(answer && editing !== id) {
            return (
              <button key={id} type="button" className={styles.answered} data-question={id} onClick={() => handleEdit(id)}>
                <span className={styles.answeredLabel}>{label} <span className={styles.answer}>{answer.label}</span></span>
                <span className={styles.change}>Change</span>
              </button>
            );
          }

          return (
            <fieldset key={id} className={styles.question} tabIndex={-1}>
              <legend className={styles.legend}>{label}</legend>
              <div className={styles.options}>
                {options.map((option) => (
                  <button key={option.value} type="button" className={styles.option} aria-pressed={option === answer} onClick={() => handleAnswer(id, option.value)}>
                    <span className={styles.optionLabel}>{option.label}</span>
                    <span className={styles.description}>{option.description}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          );
        })}
      </div>

      {complete
        ? <Result steps={getSteps(steps, answers)} prompt={createPrompt(steps, answers)}/>
        : <p>Answer all questions to see the steps for your app.</p>}
    </>
  );
};

interface ResultProps extends Pick<GuideProps, 'steps'> {
  prompt: string,
}

const Result: FC<ResultProps> = ({ steps, prompt }) => {
  return (
    <>
      <section className={styles.agent} aria-labelledby="agent">
        <div className={styles.agentHeader}>
          <div className={styles.agentText}>
            <h2 id="agent" className={styles.agentTitle}>Use a coding agent</h2>
            Copy these steps as a prompt for your coding agent, or follow them yourself below.
          </div>
          <CopyButton copy={prompt} icon="copy">Copy prompt</CopyButton>
        </div>
        <details className={styles.preview}>
          <summary>Show prompt</summary>
          <pre className={styles.previewContent} tabIndex={0}>{prompt}</pre>
        </details>
      </section>

      {steps.map(({ id, title, parts }, index) => (
        <Fragment key={id}>
          <Headline id={id}>{`${index + 1}. ${title}`}</Headline>
          {/* the prompts are unique within a step */}
          {groupParts(parts).map((group) => {
            const content = group.map(({ content, prompt }) => <Fragment key={prompt}>{content}</Fragment>);

            return group[0].listItems
              ? <List key={group[0].prompt}>{content}</List>
              : <Fragment key={group[0].prompt}>{content}</Fragment>;
          })}
        </Fragment>
      ))}
    </>
  );
};
