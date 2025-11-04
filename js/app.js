// Obtiene la referencia al botón "Evaluar" por su ID en el DOM
const btnEvaluate = document.getElementById("btnEvaluate");
// Obtiene la referencia al botón "Limpiar"
const btnClear = document.getElementById("btnClear");
// Campo de entrada donde el usuario escribe la operación
const operationInput = document.getElementById("operationInput");
// Elemento donde se muestran mensajes de estado (éxito/error/progreso)
const statusMessage = document.getElementById("statusMessage");
// Elemento donde se mostrará el valor numérico del resultado
const resultValue = document.getElementById("resultValue");
// Elemento donde se renderizará el LaTeX del resultado
const resultLatex = document.getElementById("resultLatex");

// Agrega un listener al botón "Evaluar" para manejar el clic de forma asíncrona
btnEvaluate.addEventListener("click", async () => {
  // Toma el texto del input y elimina espacios al inicio y final
  const operation = operationInput.value.trim();

  // Si no hay operación escrita, muestra advertencia y sale
  if (!operation) {
    statusMessage.textContent = "Escribe una operación primero.";
    statusMessage.classList.remove("text-muted");
    statusMessage.classList.add("text-danger");
    return;
  }

  // Indica que se está consultando la API de OpenAI
  statusMessage.textContent = "Consultando OpenAI...";
  statusMessage.classList.remove("text-danger");
  statusMessage.classList.add("text-muted");

  // Coloca mensajes de "Calculando…" en los contenedores de resultado
  resultValue.innerHTML = '<span class="text-muted">Calculando…</span>';
  resultLatex.innerHTML = '<span class="text-muted">Calculando…</span>';

  try {
    // Realiza la llamada HTTP a la API de OpenAI (endpoint /v1/responses)
    const response = await fetch("https://api.openai.com/v1/responses", {
      // Método POST para enviar el prompt y parámetros del modelo
      method: "POST",
      // Cabeceras: JSON y autorización con API key
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      // Cuerpo de la petición con el modelo, instrucciones y la operación a evaluar
      body: JSON.stringify({
        model: "gpt-4.1-mini",
        input: `
          Eres una calculadora matemática.
          Debes evaluar la siguiente operación de manera precisa.

          Reglas IMPORTANTES:
          - Responde ÚNICAMENTE un JSON válido.
          - El JSON debe tener exactamente estos campos:
            {
              "resultado": number,
              "latex": string
            }
          - "resultado" es el valor numérico final de la operación.
          - "latex" es una expresión en LaTeX que muestre la operación y el resultado.
          - NO uses bloques de código, NO uses \`\`\`, NO pongas la palabra json.
          - Responde solo el JSON, sin texto adicional.

          Operación: ${operation}
        `,
        // Temperatura 0 para respuestas deterministas y precisas
        temperature: 0,
      }),
    });

    // Si el HTTP status no es OK (200–299), leer texto de error y lanzar excepción
    if (!response.ok) {
      const errorText = await response.text();
      console.error("Error HTTP:", response.status, errorText);
      throw new Error(`Error HTTP ${response.status}`);
    }

    // Parsea el cuerpo JSON de la respuesta
    const data = await response.json();
    // Log completo de lo que devolvió OpenAI (útil para depuración)
    console.log("Respuesta completa de OpenAI:", data);

    // Intenta obtener el texto de salida del objeto devuelto por la API
    let rawText = data.output_text;
    // Fallback: algunos modelos/formatos devuelven el texto en rutas alternativas
    if (!rawText && data.output && data.output[0]?.content?.[0]?.text) {
      rawText = data.output[0].content[0].text;
    }

    // Si no se logró extraer texto, se considera error
    if (!rawText) {
      throw new Error("No se encontró el texto de salida en la respuesta.");
    }

    // Muestra en consola el texto en bruto antes de limpiar/parsear
    console.log("Texto bruto de la IA:", rawText);

    // 🔧 Limpia espacios sobrantes del texto
    rawText = rawText.trim();

    // Si la IA envolvió el JSON en bloques ```...```, se remueven
    if (rawText.startsWith("```")) {
      // Localiza el primer salto de línea y recorta la cabecera ``` o ```json
      const firstNewline = rawText.indexOf("\n");
      if (firstNewline !== -1) {
        rawText = rawText.slice(firstNewline + 1);
      }
      // Quita los tres backticks finales si existen
      if (rawText.endsWith("```")) {
        rawText = rawText.slice(0, -3);
      }
      // Limpieza final de espacios
      rawText = rawText.trim();
    }

    // Intento de parseo del JSON devuelto por la IA
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      // Si no se puede parsear, loguea el texto crudo y lanza error amigable
      console.error("No se pudo hacer JSON.parse(rawText):", rawText);
      throw new Error(
        "La IA no regresó un JSON limpio/parseable. Revisa la consola."
      );
    }

    // Extrae los campos esperados del JSON
    const { resultado, latex } = parsed;

    // Valida que existan y tengan el tipo correcto
    if (resultado === undefined || typeof latex !== "string") {
      throw new Error(
        "El JSON no contiene los campos 'resultado' y 'latex' como se esperaba."
      );
    }

    // Muestra el resultado numérico tal cual
    resultValue.textContent = resultado;
    // Inserta el LaTeX entre $$...$$ para que MathJax lo renderice
    resultLatex.innerHTML = `$$${latex}$$`;

    // Si MathJax está disponible con typesetPromise, dispara el render
    if (window.MathJax?.typesetPromise) {
      window.MathJax.typesetPromise();
    }

    // Actualiza el mensaje de estado indicando éxito
    statusMessage.textContent = "Operación evaluada correctamente ✅";
    statusMessage.classList.remove("text-danger");
    statusMessage.classList.add("text-success");
  } catch (err) {
    // Cualquier error (HTTP, parseo, lógica) cae aquí
    console.error(err);
    // Muestra mensaje de error para el usuario
    statusMessage.textContent =
      "Ocurrió un error al llamar a la API o parsear el JSON.";
    statusMessage.classList.remove("text-success", "text-muted");
    statusMessage.classList.add("text-danger");
    // Deja mensajes de “sin resultado” en ambos contenedores
    resultValue.innerHTML =
      '<span class="text-muted">Sin resultado por error…</span>';
    resultLatex.innerHTML =
      '<span class="text-muted">Sin resultado por error…</span>';
  }
});

// Agrega un listener al botón "Limpiar" para resetear campos y mensajes
btnClear.addEventListener("click", () => {
  // Borra el campo de operación
  operationInput.value = "";
  // Limpia el mensaje de estado
  statusMessage.textContent = "";
  // Muestra marcador de “sin resultado” en el valor
  resultValue.innerHTML = '<span class="text-muted">Sin resultado aún…</span>';
  // Muestra marcador de “sin resultado” en el LaTeX
  resultLatex.innerHTML = '<span class="text-muted">Sin resultado aún…</span>';
});
