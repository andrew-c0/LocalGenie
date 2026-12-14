import { Button, Input } from "@fluentui/react-components";
import { DismissRegular } from "@fluentui/react-icons";
import { useState } from "react";
import { addKeyword } from "../../../utils/benchmarkDraft";
import { Flex } from "../../ui/Flex/Flex";
import { HelpLabel } from "../../ui/HelpLabel/HelpLabel";
import { IconButton } from "../../ui/IconButton/IconButton";
import "./KeywordsField.css";

const KEYWORDS_HELP =
  "A reply passes when its words match the keywords, as whole words, ignoring case. The keyword rule decides whether one keyword or all of them must match.";

interface KeywordsFieldProps {
  keywords: string[];
  onChange: (keywords: string[]) => void;
}

/**
 * The expected keywords of a prompt: a box to type one (Enter adds it and does not submit the form), and
 * the keywords added so far, each with a remove button.
 */
export function KeywordsField({ keywords, onChange }: KeywordsFieldProps) {
  const [entry, setEntry] = useState("");

  const add = () => {
    const next = addKeyword(keywords, entry);
    setEntry("");
    onChange(next);
  };

  return (
    <Flex direction="column" gap="s">
      <HelpLabel label="Expected keywords" help={KEYWORDS_HELP} />
      <div className="keywords-field__entry">
        <Input
          aria-label="Keyword"
          value={entry}
          placeholder="Type a keyword and press Enter"
          onChange={(_, data) => setEntry(data.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
        <Button appearance="secondary" onClick={add}>
          Add keyword
        </Button>
      </div>

      {keywords.length > 0 && (
        <ul className="keywords-field__list" aria-label="Keywords">
          {keywords.map((keyword) => (
            <li key={keyword} className="keywords-field__item">
              <span>{keyword}</span>
              <IconButton
                icon={<DismissRegular />}
                label={`Remove ${keyword}`}
                onClick={() => onChange(keywords.filter((k) => k !== keyword))}
              />
            </li>
          ))}
        </ul>
      )}
    </Flex>
  );
}
