# Your own sound effects

Put files here to replace the built-in sounds, then refresh the page
(or rebuild, for a production build).

Name each file after its game event. `.mp3`, `.wav`, `.ogg` and `.m4a` all work.

| File          | Plays when                  |
| ------------- | --------------------------- |
| `count.mp3`   | 3, 2, 1 countdown           |
| `go.mp3`      | The round starts            |
| `key.mp3`     | A digit is typed            |
| `correct.mp3` | Right answer                |
| `wrong.mp3`   | Wrong answer                |
| `timeout.mp3` | Time runs out               |
| `levelup.mp3` | Level up                    |
| `oneup.mp3`   | A heart is won back         |
| `over.mp3`    | Game over                   |
| `pause.mp3`   | Game paused                 |
| `resume.mp3`  | Game resumed                |
| `menu.mp3`    | Back to the menu            |

Keep sounds short: under half a second for `key`, `correct` and `wrong`.
Each sound cuts off the one before it.

Audio files here are ignored by git, because licensed sounds usually cannot be
shared in a public repository.
