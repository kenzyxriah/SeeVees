from typing import Any, Optional
from common.logger import logger
from models.question import Question, QuestionTypeEnum
from lib.ast_check import run as ast_run
from services.ai_service import score_essay


def strip_surrounding_quotes(value: str) -> str:
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
        value = value[1:-1]
    return value

async def grade_submission(
    questions: list[Question],
    candidate_answers: dict[str, Any],
    pass_score: Optional[int] = None,
) -> tuple[int, bool, dict[str, Any]]:
    """
    Auto-grade MCQ and Coding questions for a candidate test submission.

    Args:
        questions (list[Question]): List of Question models attached to the test.
        candidate_answers (dict[str, Any]): Dictionary mapping question_id string to the candidate's answer.
        pass_score (Optional[int]): Minimum passing score threshold required for the test, or None.

    Returns:
        tuple[int, bool, dict[str, Any]]:
            - total_score (int): Total points earned across all questions.
            - is_passed (bool): True if total_score >= pass_score or if no pass_score is set.
            - breakdown (dict[str, Any]): Detailed question-by-question scoring summary.
    """
    total_score = 0
    max_possible_points = 0
    breakdown = {}

    for question in questions:
        q_id_str = str(question.id)
        max_possible_points += question.points
        answer = candidate_answers.get(q_id_str)

        is_correct = False
        points_earned = 0
        stdout, stderr, returncode = None, None, None
        essay_explanation = None
        rubric = ""

        if answer is None:
            logger.info(f"Question {q_id_str} unanswered by candidate")

        elif question.type == QuestionTypeEnum.CODING:
            result = await ast_run(str(answer))
            stdout = result.get("stdout")
            stderr = result.get("stderr")
            returncode = result.get("returncode")
                
            stdout_stripped = str(stdout).strip() if stdout is not None else ""
            expected_stripped = strip_surrounding_quotes(str(question.correct_answer))
            
            if stdout_stripped == expected_stripped:
                is_correct = True
                points_earned = question.points

        elif question.type == QuestionTypeEnum.ESSAY:
            if question.test_cases and isinstance(question.test_cases, dict):
                rubric = question.test_cases.get("rubric") or ""
            essay_result = await score_essay(question=str(question.content), answer=str(answer),rubric=rubric, max_score=question.points)
            points_earned: int = essay_result.get("score")
            is_correct = points_earned > 0
            essay_explanation = essay_result.get("explanation")

        elif str(answer).strip().lower() == str(question.correct_answer).strip().lower():
            is_correct = True
            points_earned = question.points

        total_score += points_earned
        breakdown[q_id_str] = {
            "type": question.type,
            "points_earned": points_earned,
            "points_possible": question.points,
            "is_correct": is_correct,
            "correct_answer": question.correct_answer,
            "test_cases": question.test_cases
        }
        if question.type == QuestionTypeEnum.CODING:
            breakdown[q_id_str]["stdout"] = stdout
            breakdown[q_id_str]["stderr"] = stderr
        if essay_explanation:
            breakdown[q_id_str]["explanation"] = essay_explanation
     
    pass_check = pass_score is not None
    is_passed = (total_score >= pass_score) if pass_check else True
    logger.info(f"Grading complete. Total Score: {total_score}/{max_possible_points}")
    
    if pass_check:
        logger.info(f"Test passed: {is_passed}")
    else:
        logger.info("Test has no pass score set. Automatic success")
        
    return total_score, is_passed, breakdown
