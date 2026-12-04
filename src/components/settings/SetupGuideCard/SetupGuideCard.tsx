import { Button, Card } from "@fluentui/react-components";
import { useNavigate } from "react-router-dom";
import { Flex } from "../../ui/Flex/Flex";
import { BodyStrong, Meta } from "../../ui/Typography/Typography";

/** Opens the first-run setup guide again. It only navigates: no saved setting is changed. */
export default function SetupGuideCard() {
  const navigate = useNavigate();

  return (
    <Card>
      <Flex align="center" justify="between" gap="m" wrap>
        <Flex direction="column" gap="xs">
          <BodyStrong>Setup guide</BodyStrong>
          <Meta>Go through the first-run setup again</Meta>
        </Flex>
        <Button appearance="secondary" onClick={() => navigate("/setup/welcome")}>
          Run setup
        </Button>
      </Flex>
    </Card>
  );
}
