import { BeakerRegular, BotRegular, ChatRegular, CubeRegular } from "@fluentui/react-icons";
import { SetupPageFrame } from "../../components/setup/SetupPageFrame/SetupPageFrame";
import { WelcomeFeatureTile } from "../../components/setup/WelcomeFeatureTile/WelcomeFeatureTile";
import { BodyStrong, Meta, Secondary } from "../../components/ui/Typography/Typography";
import "./SetupWelcomePage.css";

/** The short list of what the guide does, in order. */
const SETUP_PLAN = [
  "Install the chat engine, which the next step needs. Optionally add the image and speech engines.",
  "Download a first chat model that fits this PC, and load it.",
];

/** The first step: what LocalGenie is and what the setup will do. Nothing is installed here. */
export default function SetupWelcomePage() {
  return (
    <SetupPageFrame
      title="Welcome to LocalGenie"
      subtitle="Run language models on this PC: on the CPU, the GPU or the Qualcomm NPU, with no cloud and no API key."
    >
      <div className="setup-welcome__tiles">
        <WelcomeFeatureTile
          icon={<ChatRegular fontSize={24} />}
          title="Chat"
          text="Talk to a model that runs on this PC, with text, pictures and audio."
        />
        <WelcomeFeatureTile
          icon={<BotRegular fontSize={24} />}
          title="Dispatch"
          text="Long conversations the app works on in the background, even in the tray."
        />
        <WelcomeFeatureTile
          icon={<BeakerRegular fontSize={24} />}
          title="Playground"
          text="Image, speech, upscaling and OCR tools, each with its own models."
        />
        <WelcomeFeatureTile
          icon={<CubeRegular fontSize={24} />}
          title="Models"
          text="Browse Hugging Face and Qualcomm AI Hub, and manage what is installed."
        />
      </div>

      <div className="setup-welcome__plan">
        <BodyStrong>What the setup does</BodyStrong>
        <ol className="setup-welcome__plan-list">
          {SETUP_PLAN.map((line) => (
            <li key={line}>
              <Secondary>{line}</Secondary>
            </li>
          ))}
        </ol>
        <Meta>It takes a few minutes. You can skip it at any time and set things up later.</Meta>
      </div>
    </SetupPageFrame>
  );
}
