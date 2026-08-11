GENERATE_DRAFT_TEST_TOOL: dict = {
    "type": "function",
    "function": {
        "name": "generate_test_draft",
        "description": (
            "Generate a structured technical test draft from a topic description. "
            "Produces a test title and a list of ready-to-render questions spanning "
            "MCQ, coding, and essay types, each with content, correct answer, "
            "options, test cases, and points."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "task": {
                    "type": "string",
                    "description": (
                        "A description of the topic or objective the test should cover."
                    ),
                },
                "difficulty": {
                    "type": "string",
                    "enum": ["easy", "medium", "hard"],
                    "description": "Difficulty level for the generated questions.",
                },
                "randomness": {
                    "type": "number",
                    "minimum": 0.0,
                    "maximum": 1.5,
                    "description": (
                        "Sampling temperature. Higher values produce more varied and "
                        "creative questions. Defaults to 0.7."
                    ),
                },
                "num_questions": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 30,
                    "description": "Approximate number of questions to generate. Defaults to 7.",
                },
                "duration_minutes": {
                    "type": "integer",
                    "minimum": 1,
                    "maximum": 300,
                    "description": "Suggested test duration in minutes. Defaults to 30.",
                },
                "pass_score": {
                    "type": "integer",
                    "minimum": 0,
                    "description": "Suggested passing score from 0+",
                },
            },
            "required": ["task", "difficulty", "randomness", "num_questions", "duration_minutes", "pass_score"],
        },
    },
}

