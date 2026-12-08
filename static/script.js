let miGrafica = null; 
let alertasGlobal = []; 

// --- Función genérica para abrir modales ---
function abrirModal(id) { document.getElementById(id).style.display = 'flex'; }

function iniciarSesion() {
    const correo = document.getElementById("login-correo").value;
    const password = document.getElementById("login-password").value;
    const errorMsg = document.getElementById("login-error");
    
    fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo: correo, password: password })
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            document.getElementById("pantalla-login").style.display = "none";
            document.getElementById("pantalla-app").style.display = "flex";
            document.getElementById("info-usuario").innerText = data.nombre;
            actualizarContadorAlertas(); 
            setInterval(actualizarContadorAlertas, 10000); 
            cambiarModulo("instancias", "Overview", "Información de instancia");
        } else {
            errorMsg.innerText = data.error;
        }
    });
}

function cerrarSesion() { window.location.reload(); }

function actualizarContadorAlertas() {
    fetch('/api/alertas-no-leidas')
        .then(res => res.json())
        .then(data => {
            const contador = document.getElementById("contador-alertas");
            if (data.count > 0) {
                contador.innerText = data.count;
                contador.style.display = "block";
            } else {
                contador.style.display = "none";
            }
        });
}

document.addEventListener("DOMContentLoaded", function() {
    const botonesMenu = document.querySelectorAll("#menu-lateral li");
    
    botonesMenu.forEach(boton => {
        boton.addEventListener("click", function() {
            botonesMenu.forEach(b => b.classList.remove("active"));
            this.classList.add("active");

            const modulo = this.getAttribute("data-modulo");
            const tituloPagina = this.innerText;
            
            const subtitulos = {
                "instancias": "Información de instancia",
                "usuarios": "Gestión de Usuarios y Roles",
                "basesdedatos": "Catálogo de Bases de Datos (Gastronomía)",
                "consultas": "Análisis de rendimiento (Queries)",
                "respaldos": "Historial de Respaldos",
                "alertas": "Errores y Alertas Severas",
                "bitacora": "Registro de Actividades del Sistema",
                "planeacion": "Planeación de Capacidad (Semáforo)",
                "desempeno": "Métricas de Desempeño",
                "recomendaciones": "Recomendaciones del Sistema",
                "trazas": "Análisis de Trazas y Errores",
                "clasificacion": "Clasificación de Datos"
            };

            cambiarModulo(modulo, tituloPagina, subtitulos[modulo]);
        });
    });
});

function cambiarModulo(modulo, tituloPagina, tituloPanel) {
    document.getElementById("titulo-pagina").innerText = tituloPagina;
    document.getElementById("titulo-panel").innerText = tituloPanel;
    
    const buscador = document.getElementById("buscador-alertas");
    if (modulo === "alertas") {
        buscador.style.display = "inline-block";
        buscador.value = ""; 
    } else {
        buscador.style.display = "none";
    }

    const btnAccion = document.getElementById("btn-accion");
    if (modulo === "instancias") {
        btnAccion.style.display = "block";
        btnAccion.innerText = "+ Nueva Instancia";
        btnAccion.onclick = () => {
            fetch('/api/lista-usuarios')
                .then(res => res.json())
                .then(usuarios => {
                    const selectUser = document.getElementById('inst-usuario');
                    selectUser.innerHTML = '<option value="">-- Selecciona un usuario de BD --</option>';
                    usuarios.forEach(u => {
                        selectUser.innerHTML += `<option value="${u.correo}">${u.nombre} (${u.correo})</option>`;
                    });
                    document.getElementById('modal-instancia').style.display = 'flex';
                })
                .catch(err => alert("Error al cargar usuarios de la BD"));
        };
    } else if (modulo === "respaldos") {
        btnAccion.style.display = "block";
        btnAccion.innerText = "+ Nuevo Respaldo";
        btnAccion.onclick = () => {
            fetch('/api/lista-bd')
                .then(res => res.json())
                .then(bds => {
                    const selectBd = document.getElementById('resp-bd');
                    selectBd.innerHTML = '<option value="">Selecciona una BD...</option>';
                    bds.forEach(bd => {
                        selectBd.innerHTML += `<option value="${bd.nombre}">${bd.nombre}</option>`;
                    });
                    document.getElementById('modal-respaldo').style.display = 'flex';
                })
                .catch(err => alert("Error al cargar bases de datos"));
        };
    } else {
        btnAccion.style.display = "none";
    }

    const contGrafica = document.getElementById("contenedor-grafica");
    contGrafica.style.display = (modulo === "instancias") ? "block" : "none";

    const contenedor = document.getElementById("contenido-dinamico");
    contenedor.innerHTML = "<p>Consultando base de datos...</p>";


    // --- MÓDULO DE PLANEACIÓN DE CAPACIDAD ---
    if (modulo === "planeacion") {
        fetch('/api/planeacion')
            .then(res => res.json())
            .then(data => {
                if (data.length === 0) {
                    contenedor.innerHTML = "<p>No hay métricas de rendimiento registradas aún.</p>";
                    return;
                }
                let html = '<div style="display: flex; flex-direction: column; gap: 20px;">';
                data.forEach(d => {
                    html += `
                        <div style="padding: 15px; background: #f8f9fa; border-radius: 10px; border-left: 5px solid #5B8DEF;">
                            <h3>${d.alias}</h3>
                            <div style="display: flex; gap: 20px; margin-top: 10px;">
                                <div><strong>CPU:</strong> ${d.cpu}</div>
                                <div><strong>RAM:</strong> ${d.ram}</div>
                                <div><strong>Disco:</strong> ${d.disco}</div>
                                <div><strong>Proyección:</strong> ${d.proyeccion}</div>
                                <div><strong>Riesgo:</strong> <span style="color:${d.riesgo === 'Alto' ? 'red' : (d.riesgo === 'Medio' ? 'orange' : 'green')}">${d.riesgo}</span></div>
                            </div>
                        </div>
                    `;
                });
                html += '</div>';
                contenedor.innerHTML = html;
            });
        return;
    }

    // --- NUEVOS MÓDULOS ---
    if (modulo === "desempeno") {
        fetch('/api/desempeno')
            .then(res => res.json())
            .then(datos => {
                if(datos.length === 0) { contenedor.innerHTML = "<p>No hay métricas registradas.</p>"; return; }
                let html = '<table class="tabla-datos"><thead><tr><th>INSTANCIA</th><th>CPU</th><th>RAM</th><th>DISCO USADO</th><th>FECHA CAPTURA</th></tr></thead><tbody>';
                datos.forEach(d => {
                    html += `<tr>
                        <td>${d.alias}</td><td>${d.cpu}</td><td>${d.ram}</td><td>${d.disco}</td><td>${d.fecha}</td>
                    </tr>`;
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;
            });
        return;
    }

    if (modulo === "recomendaciones") {
        fetch('/api/recomendaciones')
            .then(res => res.json())
            .then(datos => {
                let html = `<div style="margin-bottom: 15px;">
                    <button onclick="abrirModalTicket()" class="btn-primary" style="width: auto; padding: 8px 15px;">+ Abrir Ticket de Observación</button>
                </div>`;
                
                if(datos.length === 0) { html += "<p>No hay recomendaciones ni tickets por ahora.</p>"; }
                else {
                    html += '<table class="tabla-datos"><thead><tr><th>INSTANCIA</th><th>TÍTULO</th><th>DESCRIPCIÓN</th><th>FECHA</th></tr></thead><tbody>';
                    datos.forEach(d => {
                        html += `<tr>
                            <td>${d.alias}</td>
                            <td><strong>${d.titulo}</strong></td>
                            <td>${d.descripcion}</td>
                            <td>${d.fecha}</td>
                        </tr>`;
                    });
                    html += '</tbody></table>';
                }
                contenedor.innerHTML = html;
            });
        return;
    }

    if (modulo === "trazas") {
        fetch('/api/trazas')
            .then(res => res.json())
            .then(datos => {
                if(datos.length === 0) { contenedor.innerHTML = "<p>No hay trazas de errores registradas.</p>"; return; }
                let html = '<table class="tabla-datos"><thead><tr><th>INSTANCIA</th><th>OBJETO INVOLUCRADO</th><th>EVENTO CAPTURADO</th><th>FECHA</th></tr></thead><tbody>';
                datos.forEach(d => {
                    html += `<tr>
                        <td>${d.alias}</td>
                        <td>${d.objeto}</td>
                        <td><span style="color: #c0392b; font-family: monospace; font-size: 0.8rem;">${d.evento}</span></td>
                        <td>${d.fecha}</td>
                    </tr>`;
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;
            });
        return;
    }

    if (modulo === "clasificacion") {
        fetch('/api/clasificacion')
            .then(res => res.json())
            .then(datos => {
                if(datos.length === 0) { contenedor.innerHTML = "<p>No hay datos clasificados.</p>"; return; }
                let html = '<table class="tabla-datos"><thead><tr><th>BASE DE DATOS</th><th>CLASIFICACIÓN DE DATOS</th><th>ESTADO</th><th>TAMAÑO</th></tr></thead><tbody>';
                datos.forEach(d => {
                    // Le damos color a la clasificación (Rojo para confidencial, Verde para público)
                    let color = d.tipo_dato === "Confidencial" ? "#c0392b" : "#27ae60";
                    html += `<tr>
                        <td>${d.bd}</td>
                        <td><span style="background: ${color}; color: white; padding: 2px 8px; border-radius: 10px; font-size: 0.8rem;">${d.tipo_dato}</span></td>
                        <td>${d.estado}</td>
                        <td>${d.tamano}</td>
                    </tr>`;
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;
            });
        return;
    }

    // --- CONSULTAS A LA API ---
    fetch(`/api/${modulo}`)
        .then(res => res.json())
        .then(datos => {
            if (datos.error) {
                contenedor.innerHTML = `<p style="color:red;">${datos.error}</p>`;
                return;
            }
            if (datos.length === 0) {
                contenedor.innerHTML = "<p>No hay registros.</p>";
                return;
            }

            if (modulo === "instancias") {
                let html = "";
                datos.forEach(item => {
                    html += `
                        <div class="tarjeta">
                            <div style="display: flex; justify-content: space-between;">
                                <h3>${item.alias}</h3>
                                <span style="background: #e3f2fd; color: #1565c0; padding: 2px 8px; border-radius: 10px; font-size: 0.75rem; height: fit-content;">Producción</span>
                            </div>
                            <p><strong>IP:</strong> ${item.ip} | <strong>Versión:</strong> ${item.version}</p>
                            <p><strong>Estado:</strong> <span style="color:${item.estado === 'Online' ? 'green' : 'red'}">${item.estado}</span></p>
                            <p class="salud">Health Score: ${item.salud}/100</p>
                            <p style="font-size: 0.75rem; color: #888; margin-top: 10px;">Último latido: ${item.latido}</p>
                        </div>`;
                });
                contenedor.innerHTML = html;
                dibujarGrafica();
            
            } else if (modulo === "usuarios") {
                // --- TABLA DE USUARIOS CON APROBACIÓN ---
                let html = '<table class="tabla-datos"><thead><tr><th>NOMBRE</th><th>CORREO</th><th>ROL</th><th>ACTIVO</th><th>EXPIRACIÓN</th><th>ACCIONES</th></tr></thead><tbody>';
                datos.forEach(u => {
                    let acciones = '';
                    // Si el usuario NO está activo, le mostramos los botones
                    if (u.activo === "No") { 
                        acciones = `
                            <button onclick="aprobarUsuario(${u.id})" class="btn-primary" style="padding: 4px 8px; font-size: 0.8rem; background-color: #28a745; margin-bottom: 2px;">Aprobar</button>
                            <button onclick="rechazarUsuario(${u.id})" class="btn-logout" style="padding: 4px 8px; font-size: 0.8rem;">Rechazar</button>
                        `;
                    } else {
                        acciones = '<span style="color: gray; font-size: 0.8rem;">-</span>';
                    }
                    html += `<tr>
                        <td>${u.nombre}</td>
                        <td>${u.correo}</td>
                        <td>${u.rol}</td>
                        <td><span style="color:${u.activo === 'Sí' ? 'green' : 'red'}">${u.activo}</span></td>
                        <td>${u.expiracion}</td>
                        <td>${acciones}</td>
                    </tr>`;
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;

            } else if (modulo === "alertas") {
                alertasGlobal = datos; 
                renderizarTablaAlertas(alertasGlobal);
            
            } else if (modulo === "respaldos") {
                let html = '<table class="tabla-datos"><thead><tr><th>BASE DE DATOS</th><th>TIPO</th><th>ESTADO</th><th>TAMAÑO</th><th>OPCIONES</th><th>ACCIONES</th></tr></thead><tbody>';
                datos.forEach(r => {
                    html += `<tr>
                        <td>${r.bd}</td><td>${r.tipo}</td><td>${r.estado}</td><td>${r.tamano}</td><td>${r.opciones}</td>
                        <td>
                            <button onclick="restaurarRespaldo('${r.bd}', '${r.ruta}')" class="btn-primary" style="padding: 4px 8px; font-size: 0.8rem; background-color: #28a745; margin-bottom: 2px;">Restaurar</button>
                            <button onclick="eliminarRespaldo(${r.id})" class="btn-logout" style="padding: 4px 8px; font-size: 0.8rem; margin-bottom: 2px;">Eliminar</button>
                        </td>
                    </tr>`;
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;

            } else if (modulo === "basesdedatos") {
                // --- TABLA DE BASES DE DATOS CON ACCIONES REALES ---
                let html = '<table class="tabla-datos"><thead><tr><th>NOMBRE</th><th>MODELO</th><th>ESTADO</th><th>TAMAÑO</th><th>MEMORIA</th><th>CPU</th><th>LATENCIA I/O</th><th>ACCIONES</th></tr></thead><tbody>';
                datos.forEach(bd => {
                    html += `<tr>
                        <td>${bd.nombre}</td><td>${bd.modelo}</td><td>${bd.estado}</td><td>${bd.tamano}</td><td>${bd.memoria}</td><td>${bd.cpu}</td><td>${bd.io}</td>
                        <td>
                            <button onclick="accionBD('copiar', '${bd.nombre}')" class="btn-primary" style="padding: 2px 5px; font-size: 0.7rem;">Copiar</button>
                            <button onclick="accionBD('snapshot', '${bd.nombre}')" class="btn-primary" style="padding: 2px 5px; font-size: 0.7rem; background:#ff9800;">Snapshot</button>
                            <button onclick="accionBD('excluir', '${bd.nombre}')" class="btn-logout" style="padding: 2px 5px; font-size: 0.7rem;">Excluir</button>
                        </td>
                    </tr>`;
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;

            } else {
                let html = '<table class="tabla-datos"><thead><tr>';
                for (let col in datos[0]) { html += `<th>${col.replace(/_/g, ' ').toUpperCase()}</th>`; }
                html += '</tr></thead><tbody>';
                datos.forEach(fila => {
                    html += '<tr>';
                    for (let col in fila) { html += `<td>${fila[col] !== null ? fila[col] : '-'}</td>`; }
                    html += '</tr>';
                });
                html += '</tbody></table>';
                contenedor.innerHTML = html;
            }
        });
}

// --- LÓGICA DE ACCIONES DE RESPALDO ---
function restaurarRespaldo(bd, ruta) {
    if (confirm(`¿Estás seguro de que deseas restaurar la base de datos ${bd}?`)) {
        fetch('/api/restaurar-respaldo', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ bd: bd, ruta: ruta })
        }).then(res => res.json()).then(res => {
            if (res.success) { alert(`✅ Restauración de ${bd} completada exitosamente.`); }
        });
    }
}

function eliminarRespaldo(id) {
    if (confirm("¿Estás seguro de que deseas eliminar este respaldo?")) {
        fetch(`/api/eliminar-respaldo/${id}`, { method: 'DELETE' })
            .then(res => res.json())
            .then(res => {
                if (res.success) { cambiarModulo("respaldos", "Respaldo y recuperación", "Historial de Respaldos"); }
                else { alert("Error al eliminar: " + res.error); }
            });
    }
}

// --- LÓGICA DE ACCIONES DE BASES DE DATOS ---
function accionBD(accion, nombre) {
    if (accion === 'excluir') {
        if(!confirm(`¿Estás seguro de excluir ${nombre} del monitoreo?`)) return;
    }
    
    fetch('/api/accion-bd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: accion, nombre_bd: nombre })
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            alert("✅ " + data.mensaje);
            cambiarModulo("basesdedatos", "Bases de datos", "Catálogo de Bases de Datos (Gastronomía)");
        } else {
            alert("Error: " + data.error);
        }
    });
}

// --- LÓGICA DE ALERTAS ---
function renderizarTablaAlertas(alertas) {
    const contenedor = document.getElementById("contenido-dinamico");
    if (alertas.length === 0) { contenedor.innerHTML = "<p>No se encontraron alertas.</p>"; return; }

    let html = '<table class="tabla-datos"><thead><tr><th>FECHA</th><th>ORIGEN</th><th>SEVERIDAD</th><th>MENSAJE</th><th>ACCIÓN</th></tr></thead><tbody>';
    alertas.forEach(a => {
        const leidaEstilo = a.leida ? 'opacity: 0.6;' : 'font-weight: bold;';
        const btnLeer = a.leida ? '<span style="color:green;">✔ Leída</span>' : `<button onclick="marcarLeida(${a.id})" class="btn-primary" style="padding: 2px 8px; font-size:0.8rem;">Marcar Leída</button>`;
        html += `<tr style="${leidaEstilo}">
            <td>${a.fecha}</td><td>${a.origen}</td>
            <td><span style="color:${a.severidad === 'Crítica' ? 'red' : (a.severidad === 'Alta' ? 'orange' : 'blue')}">${a.severidad}</span></td>
            <td>${a.mensaje}</td><td>${btnLeer}</td>
        </tr>`;
    });
    html += '</tbody></table>';
    contenedor.innerHTML = html;
}

function filtrarAlertas() {
    const texto = document.getElementById("buscador-alertas").value.toLowerCase();
    const filtradas = alertasGlobal.filter(a => 
        a.mensaje.toLowerCase().includes(texto) || a.origen.toLowerCase().includes(texto) || a.severidad.toLowerCase().includes(texto)
    );
    renderizarTablaAlertas(filtradas);
}

function marcarLeida(id) {
    fetch(`/api/marcar-alerta-leida/${id}`, { method: 'POST' })
        .then(res => res.json())
        .then(res => {
            if(res.success) {
                cambiarModulo("alertas", "Alertas", "Errores y Alertas Severas");
                actualizarContadorAlertas();
            }
        });
}

// --- LÓGICA DE GRÁFICA ---
function dibujarGrafica() {
    const ctx = document.getElementById('graficaOverview').getContext('2d');
    if (miGrafica) { miGrafica.destroy(); }
    miGrafica = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: ['Datos Usados (MB)', 'Espacio Libre (MB)'],
            datasets: [{ data: [45000, 55000], backgroundColor: ['#5B8DEF', '#E6F0FA'] }]
        },
        options: { plugins: { title: { display: true, text: 'Uso de Almacenamiento Global', font: {size: 14} } } }
    });
}

function cerrarModal(id) { document.getElementById(id).style.display = 'none'; }

// --- LÓGICA DE FORMULARIOS ---
function guardarInstancia() {
    const alias = document.getElementById("inst-alias").value;
    const ip = document.getElementById("inst-ip").value;
    const puerto = document.getElementById("inst-puerto").value;
    const version = document.getElementById("inst-version").value;
    const usuario = document.getElementById("inst-usuario").value;
    
    if (alias === "" || ip === "" || version === "" || usuario === "") {
        alert("⚠️ Error: Debes seleccionar Sucursal, Versión, Usuario y llenar la IP.");
        return;
    }
    const regexIP = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
    if (!regexIP.test(ip)) { alert("⚠️ Error: La dirección IP no es válida."); return; }
    
    const numPuerto = parseInt(puerto);
    if (isNaN(numPuerto) || numPuerto < 1 || numPuerto > 65535) { alert("⚠️ Error: Puerto inválido."); return; }

    const data = {
        alias: alias, ip: ip, puerto: puerto, version: version,
        plataforma: document.getElementById("inst-plataforma").value,
        auth: document.getElementById("inst-auth").value,
        usuario: usuario,
        cifrado: document.getElementById("inst-cifrado").checked,
        certificado: document.getElementById("inst-certificado").checked,
        credencialesSO: document.getElementById("inst-credenciales-so").checked
    };
    
    fetch('/api/nueva-instancia', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    }).then(res => res.json()).then(res => {
        if(res.success) { 
            cerrarModal('modal-instancia'); 
            cambiarModulo("instancias", "Overview", "Información de instancia"); 
        } else alert("Error del servidor: " + res.error);
    });
}

function guardarRespaldo() {
    const bdSeleccionada = document.getElementById("resp-bd").value;
    if (bdSeleccionada === "") { alert("⚠️ Por favor, selecciona una base de datos."); return; }

    const data = {
        bd: bdSeleccionada,
        tipo: document.getElementById("resp-tipo").value,
        destino: document.getElementById("resp-destino").value
    };
    
    fetch('/api/nuevo-respaldo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    }).then(res => res.json()).then(res => {
        if(res.success) { 
            cerrarModal('modal-respaldo'); 
            cambiarModulo("respaldos", "Respaldo y recuperación", "Historial de Respaldos"); 
        } else alert("Error: " + res.error);
    });
}

// --- FUNCIONES DE REGISTRO, RECUPERACIÓN Y APROBACIÓN ---
function registrarUsuario() {
    const nombre = document.getElementById("reg-nombre").value;
    const correo = document.getElementById("reg-correo").value;
    const password = document.getElementById("reg-password").value;

    if (!nombre || !correo || !password) {
        alert("Por favor, llena todos los campos.");
        return;
    }

    fetch('/api/registro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre, correo, password })
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            alert("✅ " + data.message); 
            cerrarModal('modal-registro');
        } else {
            alert("Error: " + data.error);
        }
    });
}

function recuperarPassword() {
    const correo = document.getElementById("rec-correo").value;
    if (!correo) { alert("Ingresa tu correo."); return; }

    fetch('/api/recuperar-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo })
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            alert(`✅ Se ha generado una contraseña temporal: ${data.temp_password}\n(En un sistema real se enviaría por correo).`);
            cerrarModal('modal-recuperar');
        } else {
            alert("Error: " + data.error);
        }
    });
}

function aprobarUsuario(id) {
    const rol = prompt("Ingresa el ID del rol a asignar:\n1 = Administrador (Admin DBA)\n2 = DBA Junior\n3 = Auditor", "1");
    if (!rol) return;

    fetch('/api/aprobar-usuario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id, id_rol: parseInt(rol) })
    })
    .then(res => res.json())
    .then(data => {
        if (data.success) {
            alert("✅ Usuario aprobado y activado.");
            cambiarModulo("usuarios", "Control de acceso", "Gestión de Usuarios y Roles");
        } else {
            alert("Error: " + data.error);
        }
    });
}

function rechazarUsuario(id) {
    if (confirm("¿Seguro que deseas rechazar y eliminar esta solicitud?")) {
        fetch('/api/rechazar-usuario', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: id })
        })
        .then(res => res.json())
        .then(data => {
            if (data.success) {
                cambiarModulo("usuarios", "Control de acceso", "Gestión de Usuarios y Roles");
            }
        });
    }
}
function abrirModalTicket() {
    const instancia = prompt("Ingresa el Alias o ID de la instancia (ej. Sucursal Centro):", "Sucursal Centro");
    const titulo = prompt("Título del Ticket (ej. Falla en disco duro):");
    if(!instancia || !titulo) return;
    const descripcion = prompt("Describe el problema o la observación:");

    fetch('/api/crear-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_instancia: 1, titulo: titulo, descripcion: descripcion })
    }).then(res => res.json()).then(data => {
        if(data.success) {
            alert(" Ticket abierto y registrado en la bitácora.");
            cambiarModulo("recomendaciones", "Recomendaciones", "Recomendaciones del Sistema");
        }
    });
}