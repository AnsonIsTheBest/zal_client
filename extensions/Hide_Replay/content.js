(function() {
    'use strict';

    const PENDING_MARKER = 'hide-btn-pending';
    const COMPLETED_MARKER = 'hide-btn-completed';
    const BUTTON_CLASS = 'hide-replay-btn';

    const observer = new MutationObserver(() => {
        const pristineQuery = `div[id^="room-battle-"]:not(.${PENDING_MARKER}):not(.${COMPLETED_MARKER}) .battle-controls .controls`;
        const pristineControls = document.querySelectorAll(pristineQuery);
        for (const controlsContainer of pristineControls) {
            const battleRoom = controlsContainer.closest('div[id^="room-battle-"]');
            if (battleRoom) {
                battleRoom.classList.add(PENDING_MARKER);
                createHideReplayButton(controlsContainer, battleRoom);
            }
        }

        const pendingQuery = `div[id^="room-battle-"].${PENDING_MARKER}`;
        const pendingRooms = document.querySelectorAll(pendingQuery);
        for (const room of pendingRooms) {
            const buttonExists = room.querySelector(`.${BUTTON_CLASS}`);
            if (!buttonExists) {
                const controlsContainer = room.querySelector('.battle-controls .controls');
                if (controlsContainer) {
                    createHideReplayButton(controlsContainer, room);
                }
            }
        }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    function createHideReplayButton(targetElement, battleRoom) {
        const hideButton = document.createElement('button');
        hideButton.name = 'hideReplay';
        hideButton.className = `button ${BUTTON_CLASS}`;
        hideButton.innerHTML = '<i class="fa fa-eye-slash"></i><br>Hide';

        hideButton.addEventListener('click', () => {
            const chatbox = battleRoom.querySelector('.battle-log-add form textarea:nth-child(3)');
            if (chatbox) {
                battleRoom.classList.remove(PENDING_MARKER);
                battleRoom.classList.add(COMPLETED_MARKER);

                const originalValue = chatbox.value;
                chatbox.value = '/hidereplay';
                chatbox.dispatchEvent(new KeyboardEvent('keydown', {
                    key: 'Enter', code: 'Enter', keyCode: 13, which: 13,
                    bubbles: true, cancelable: true
                }));
                chatbox.value = originalValue;

                hideButton.innerHTML = '<i class="fa fa-check"></i><br>Hidden';
                hideButton.disabled = true;

                setTimeout(() => {
                    hideButton.parentElement?.remove();
                }, 1500);
            }
        });

        const buttonParagraph = document.createElement('p');
        buttonParagraph.appendChild(hideButton);
        targetElement.appendChild(buttonParagraph);
    }
})();