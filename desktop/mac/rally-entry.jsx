import { createRoot } from "react-dom/client"
import { RallyGame } from "../../app/RallyGame"

const root = createRoot(document.getElementById("game"))
window.mountGame = (name, png) => {
  root.render(<RallyGame name={name} src={"data:image/png;base64," + png} />)
}
