from catalog_sync import merge_catalog_entries, parse_catalog_markdown


SAMPLE_MD = """
## Solutions
- [0001 - 1000](./0001-1000.md)

## Bit Manipulation
|  #  | Title | Solution | Time | Space | Difficulty | Tag | Note |
|-----|-------|----------|------|-------|------------|-----|------|
| 0136 | [Single Number](https://leetcode.com/problems/single-number/) | [Python](./Python/single-number.py) | _O(n)_ | _O(1)_ | Easy | | |
| 3064 | [Guess the Number Using Bitwise Questions I](https://leetcode.com/problems/guess-the-number-using-bitwise-questions-i/) | [Python](./Python/guess.py) | _O(logn)_ | _O(1)_ | Medium |🔒| Bit Manipulation, Interactive |

## Array
|  #  | Title | Solution | Time | Space | Difficulty | Tag | Note |
|-----|-------|----------|------|-------|------------|-----|------|
| 0136 | [Single Number](https://leetcode.com/problems/single-number/) | [Python](./Python/single-number.py) | _O(n)_ | _O(1)_ | Easy | | XOR |
"""


def test_parse_and_merge_preserves_metadata_only():
    parsed = parse_catalog_markdown(SAMPLE_MD)
    assert len(parsed) == 3

    merged = merge_catalog_entries(parsed)
    assert len(merged) == 2

    first = merged[0]
    assert first.number == 136
    assert first.slug == "single-number"
    assert first.difficulty == "Easy"
    assert first.original_link == "https://leetcode.com/problems/single-number/"
    assert "Bit Manipulation" in first.topics
    assert "Array" in first.topics
    assert "XOR" in first.topics
    assert first.is_premium is False

    second = merged[1]
    assert second.number == 3064
    assert second.is_premium is True
    assert "Interactive" in second.topics
