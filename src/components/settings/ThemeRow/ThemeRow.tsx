import { useThemeStore } from "../../../stores/themeStore";
import type { ThemeMode } from "../../../utils/themePrefs";
import { SegmentedControl, type SegmentedOption } from "../../ui/SegmentedControl/SegmentedControl";
import { SettingRow } from "../../ui/SettingRow/SettingRow";

const THEME_OPTIONS: SegmentedOption<ThemeMode>[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** The app theme: System follows Windows, Light and Dark override it. The change applies at once. */
export default function ThemeRow() {
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);

  return (
    <SettingRow label="Theme" caption="System follows the Windows light or dark setting.">
      <SegmentedControl
        options={THEME_OPTIONS}
        value={mode}
        onChange={setMode}
        aria-label="Theme"
      />
    </SettingRow>
  );
}
