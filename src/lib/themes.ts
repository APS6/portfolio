// Dark surface and accent colors from Noctalia's built-in and community palettes.
// Chart accents use the corresponding terminal colors, separated where hues coincide.
const keys = [
  "surface",
  "on-surface",
  "surface-variant",
  "on-surface-variant",
  "outline",
  "primary",
  "secondary",
  "tertiary",
  "on-tertiary",
  "hover",
  "on-hover",
  "error",
  "iris",
  "gold",
  "green",
  "blue",
] as const;
function theme(id: string, name: string, values: string) {
  const colors = values.split(" ");
  const vars = keys.map((key, i) => "--color-" + key + ":" + colors[i]).join(";");
  return { id, name, vars };
}
export const themes = [
  theme(
    "rose-pine",
    "Rosé Pine",
    "#191724 #e0def4 #26233a #908caa #403d52 #ebbcba #9ccfd8 #31748f #ffffff #524f67 #e0def4 #eb6f92 #c4a7e7 #f6c177 #a6da95 #839dee",
  ),
  theme(
    "everforest",
    "Everforest",
    "#232a2e #d3c6aa #2d353b #859289 #7a8478 #a7c080 #7fbbb3 #9da9a0 #232a2e #a7c080 #232a2e #e67e80 #d699b6 #dbbc7f #83c092 #3a94c5",
  ),
  theme(
    "tokyo-night",
    "Tokyo Night",
    "#1a1b26 #c0caf5 #24283b #9aa5ce #353d57 #7aa2f7 #bb9af7 #9ece6a #16161e #9ece6a #16161e #f7768e #7dcfff #e0af68 #9ece6a #ff9e64",
  ),
  theme(
    "gruvbox",
    "Gruvbox",
    "#282828 #fbf1c7 #3c3836 #ebdbb2 #57514e #b8bb26 #fabd2f #83a598 #282828 #83a598 #282828 #fb4934 #d3869b #fe8019 #8ec07c #83a598",
  ),
  theme(
    "nord",
    "Nord",
    "#2e3440 #eceff4 #3b4252 #d8dee9 #505a70 #8fbcbb #88c0d0 #5e81ac #2e3440 #5e81ac #2e3440 #bf616a #b48ead #ebcb8b #a3be8c #81a1c1",
  ),
  theme(
    "catppuccin",
    "Catppuccin",
    "#1e1e2e #cdd6f4 #313244 #a3b4eb #4c4f69 #cba6f7 #fab387 #94e2d5 #11111b #94e2d5 #11111b #f38ba8 #f5c2e7 #f9e2af #a6e3a1 #89b4fa",
  ),
  theme(
    "eldritch",
    "Eldritch",
    "#212337 #ebfafa #292e42 #abb4da #3b4261 #37f499 #04d1f9 #a48cf2 #171928 #a48cf2 #171928 #f16c75 #a48cf2 #e9f941 #f265b5 #83a7ff",
  ),
  theme(
    "dracula",
    "Dracula",
    "#282a36 #f8f8f2 #44475a #d6d8e0 #5a5e77 #bd93f9 #ff79c6 #8be9fd #003543 #8be9fd #003543 #ff5555 #8be9fd #f1fa8c #50fa7b #ffb86c",
  ),
  theme(
    "ayu",
    "Ayu",
    "#0b0e14 #d1d1c7 #1e222a #8e959e #565b66 #e6b450 #aad94c #39bae6 #0b0e14 #39bae6 #0b0e14 #d95757 #cda1fa #ff8f40 #90e1c6 #53bdfa",
  ),
  theme(
    "kanagawa",
    "Kanagawa",
    "#1f1f28 #c8c093 #2a2a37 #717c7c #363646 #76946a #c0a36e #7e9cd8 #1f1f28 #7e9cd8 #1f1f28 #c34043 #957fb8 #e6c384 #7fb4ca #7e9cd8",
  ),
  theme(
    "cherry-blossom",
    "Cherry Blossom",
    "#2a1922 #f3c7d7 #4d3745 #efdce8 #5c1a28 #f2c1d4 #ffd6e2 #d4a3bd #2a1b21 #f4d86a #2a1b21 #ec8a92 #9d6dff #d7a23a #89d36a #4f8fff",
  ),
  theme(
    "osaka-jade",
    "Osaka Jade",
    "#111c18 #c1c497 #17261f #a3a67f #2f6152 #549e6a #509475 #2dd5b7 #0a130f #214237 #ebfff2 #ff5345 #d2689c #e5c736 #63b07a #acd4cf",
  ),
];
export const themeStyles = themes.map(({ id, vars }) => `[data-theme="${id}"]{${vars}}`).join("\n");
